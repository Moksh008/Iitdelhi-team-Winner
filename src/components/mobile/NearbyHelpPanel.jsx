import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Clock, ExternalLink, Globe, MapPin, Navigation, Phone, Search, Sparkles } from 'lucide-react';
import {
  PLACE_CATEGORIES, MAX_RESULTS, NEW_ADDED_MONTHS, categorySearchUrl, resolvePlace, searchNearby,
} from '../../services/osmPlaces';
import { detectPlaceIntent } from '../../engine/placeIntent';
import { openState } from '../../engine/openingHours';
// The map library is loaded only when a map is first shown, so the app starts faster.
const OsmMap = lazy(() => import('./OsmMap'));

const RADII_KM = [1, 3, 5, 10, 20];

const formatDate = text => {
  const [y, m, d] = String(text).split('-').map(Number);
  if (!m) return String(y);
  return new Date(y, m - 1, d || 1).toLocaleDateString(undefined, d ? { day: 'numeric', month: 'short', year: 'numeric' } : { month: 'short', year: 'numeric' });
};

/**
 * Finds places near the place mentioned in a call, or a place the user types or
 * asks for ("pharmacies near Connaught Place", "new shops in Patiala"), using free
 * OpenStreetMap services. The phone's own location is never used.
 *
 * `request` ({ intent, at }) runs a place request found elsewhere in the app.
 */
export default function NearbyHelpPanel({ initialQuery = '', preferredCategory = 'hospital', autoSearch = false, fallbackQueries = [], request = null }) {
  const [query, setQuery] = useState(initialQuery);
  const [origin, setOrigin] = useState(null);
  const [category, setCategory] = useState(
    PLACE_CATEGORIES.some(item => item.id === preferredCategory) ? preferredCategory : 'hospital'
  );
  const [radiusKm, setRadiusKm] = useState(3);
  const [newOnly, setNewOnly] = useState(false);
  const [openNow, setOpenNow] = useState(false);
  const [withPhone, setWithPhone] = useState(false);
  const [places, setPlaces] = useState([]);
  const [status, setStatus] = useState('idle'); // idle | locating | searching | done | error
  const [message, setMessage] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [retrievedAt, setRetrievedAt] = useState(null);
  const [understood, setUnderstood] = useState('');

  const categoryInfo = PLACE_CATEGORIES.find(item => item.id === category);
  const showingNew = newOnly || Boolean(categoryInfo?.newOnly);

  const searchSeq = useRef(0);
  const runSearch = useCallback(async (center, categoryId, radius, onlyNew) => {
    const seq = ++searchSeq.current;
    setStatus('searching');
    setMessage('');
    setSelectedId(null);
    // Never show the previous category's places under the new one.
    setPlaces([]);
    try {
      // Nothing mapped within the chosen radius (common for police in smaller
      // towns): widen step by step so the user still gets the nearest places.
      const ask = km => searchNearby({ lat: center.lat, lon: center.lon, categoryId, radiusKm: km, locality: center.locality, newOnly: onlyNew });
      let result = await ask(radius);
      if (seq !== searchSeq.current) return; // a newer search has started
      let usedRadius = radius;
      let widenFailed = false;
      for (const km of RADII_KM.filter(value => value > radius)) {
        if (result.places.length || result.datesUnavailable) break;
        try {
          const wider = await ask(km);
          if (seq !== searchSeq.current) return;
          result = wider;
          usedRadius = km;
        } catch {
          // Keep what was found; say the wider search could not run.
          widenFailed = true;
          break;
        }
      }
      setPlaces(result.places);
      setRetrievedAt(result.retrievedAt);
      setStatus('done');
      const label = PLACE_CATEGORIES.find(item => item.id === categoryId)?.label.toLowerCase();
      const what = result.newOnly ? `new ${label === 'new places' ? 'places' : label}` : label;
      const notes = [];
      if (result.places.length && usedRadius > radius) {
        notes.push(`No ${what} are mapped within ${radius} km, so these are the nearest within ${usedRadius} km.`);
      }
      if (result.source === 'nominatim' && result.places.length) {
        notes.push('The OpenStreetMap places service was busy, so these results come from the OpenStreetMap search service instead and may be less complete.');
      }
      if (result.datesUnavailable) {
        notes.push('The OpenStreetMap places service is busy, and the backup service has no dates, so new places can’t be found right now. Try again in a few minutes.');
      } else if (!result.places.length) {
        if (categoryId === 'cybercrime') {
          notes.push('No cybercrime police station is mapped on OpenStreetMap near here. You can still call the national helpline 1930 or use cybercrime.gov.in.');
        } else if (result.newOnly) {
          notes.push(`No ${what} found within ${usedRadius} km: nothing nearby was added to OpenStreetMap in the last ${NEW_ADDED_MONTHS} months or has a recent opening date. Turn off “New only” to see all ${label}.`);
        } else {
          notes.push(`No ${what} are mapped on OpenStreetMap within ${usedRadius} km — not every place is on OpenStreetMap. Use the public map search below.`);
        }
        if (widenFailed) notes.push('A wider search could not run right now (the map service is busy) — try again in a minute.');
      }
      setMessage(notes.join(' '));
    } catch (error) {
      if (seq !== searchSeq.current) return;
      setPlaces([]);
      setStatus('error');
      setMessage(error.message);
    }
  }, []);

  useEffect(() => {
    if (origin) runSearch(origin, category, radiusKm, newOnly);
  }, [origin, category, radiusKm, newOnly, runSearch]);

  const searchPlace = useCallback(async (text, extraQueries = []) => {
    if (!text.trim()) return;
    setStatus('locating');
    setMessage('');
    try {
      let resolved = await resolvePlace(text);
      // e.g. a misheard landmark name: fall back to the city mentioned in the call.
      for (const extra of extraQueries) {
        if (resolved) break;
        resolved = await resolvePlace(extra);
        if (resolved) resolved = { ...resolved, approximate: true, matchedQuery: resolved.matchedQuery || extra };
      }
      if (!resolved) {
        setStatus('error');
        setMessage(`"${text.trim()}" was not found on OpenStreetMap. Try adding the city name or a nearby landmark.`);
        return;
      }
      setOrigin({ ...resolved, source: 'search', searchedFor: text.trim() });
    } catch (error) {
      setStatus('error');
      setMessage(error.message);
    }
  }, []);

  /** A request such as "new cafes near Sector 17": pick the category, then search around the place. */
  const applyIntent = useCallback((intent) => {
    setCategory(intent.categoryId);
    setNewOnly(intent.wantsNew && intent.categoryId !== 'new');
    setUnderstood(`Showing ${intent.wantsNew && intent.categoryId !== 'new' ? 'new ' : ''}${intent.label}${intent.place ? ` near ${intent.place}` : ''}.`);
    if (intent.place) {
      setQuery(intent.place);
      searchPlace(intent.place);
    } else if (!origin) {
      // Satark never reads the phone's location.
      setStatus('idle');
      setQuery('');
      setMessage(`Type your area, a landmark or a city to find ${intent.label} — Satark doesn’t use your phone’s location.`);
    }
    // With a place already chosen, the category change above re-runs the search there.
  }, [origin, searchPlace]);

  const handleSearch = (event) => {
    event?.preventDefault();
    const intent = detectPlaceIntent(query);
    if (intent) {
      applyIntent(intent);
      return;
    }
    setUnderstood('');
    searchPlace(query);
  };

  // Search straight away for a place mentioned in the call.
  const autoSearched = useRef(false);
  useEffect(() => {
    if (!autoSearch || autoSearched.current || !initialQuery.trim()) return;
    autoSearched.current = true;
    searchPlace(initialQuery, fallbackQueries.filter(q => q && q.toLowerCase() !== initialQuery.toLowerCase()));
  }, [autoSearch, initialQuery, fallbackQueries, searchPlace]);

  // A place request found elsewhere (e.g. in a checked message).
  useEffect(() => {
    if (request?.intent) applyIntent(request.intent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  const shown = useMemo(() => {
    const now = new Date();
    return places
      .map(place => ({ ...place, hours: place.openingHours ? openState(place.openingHours, now) : { state: 'unknown' } }))
      .filter(place => (!openNow || place.hours.state === 'open') && (!withPhone || place.osmPhone));
  }, [places, openNow, withPhone]);

  const selectPlace = useCallback((id, from) => {
    setSelectedId(id);
    // Marker tapped: bring its card into view. Card's "Map" tapped: bring the map into view.
    const target = from === 'map' ? document.getElementById(`place-${id.replace('/', '-')}`) : document.getElementById('nearby-map');
    target?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, []);

  // Keep the chosen category chip visible in its scrolling row, also when a request picked it.
  const chipRowRef = useRef(null);
  useEffect(() => {
    const row = chipRowRef.current;
    const chip = row?.querySelector(`#cat-${category}`);
    if (row && chip) row.scrollTo?.({ left: chip.offsetLeft - row.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2, behavior: 'smooth' });
  }, [category]);

  const busy = status === 'locating' || status === 'searching';
  const filtersHide = places.length > 0 && shown.length === 0;

  return (
    <div className="nearby" aria-label="Nearby places">
      <form className="inline-form" onSubmit={handleSearch}>
        <label htmlFor="nearby-query" className="sr-only">Place or request</label>
        <input
          id="nearby-query"
          className="input"
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="e.g. Patiala, or “pharmacies near Sector 17”"
          autoComplete="off"
          enterKeyHint="search"
        />
        <button type="submit" id="btn-nearby-search" className="btn btn-primary" disabled={!query.trim() || busy}>
          <Search size={16} /> Search
        </button>
      </form>
      {understood && <p className="fine-print" id="nearby-understood">{understood}</p>}

      <div className="chip-row" role="tablist" aria-label="Place categories" ref={chipRowRef}>
        {PLACE_CATEGORIES.map(item => (
          <button
            type="button"
            role="tab"
            key={item.id}
            id={`cat-${item.id}`}
            aria-selected={category === item.id}
            className={`chip-button ${category === item.id ? 'active' : ''}`}
            onClick={() => {
              setCategory(item.id);
              setUnderstood('');
            }}
          >
            {item.id === 'new' && <Sparkles size={13} />} {item.label}
          </button>
        ))}
      </div>

      <div className="filter-row" aria-label="Filters">
        <label htmlFor="nearby-radius" className="muted">Within</label>
        <select id="nearby-radius" className="select compact" value={radiusKm} onChange={event => setRadiusKm(Number(event.target.value))}>
          {RADII_KM.map(km => <option key={km} value={km}>{km} km</option>)}
        </select>
        {!categoryInfo?.newOnly && (
          <button type="button" id="filter-new" className={`chip-button ${newOnly ? 'active' : ''}`} aria-pressed={newOnly} onClick={() => setNewOnly(!newOnly)}>
            <Sparkles size={13} /> New only
          </button>
        )}
        <button type="button" id="filter-open" className={`chip-button ${openNow ? 'active' : ''}`} aria-pressed={openNow} onClick={() => setOpenNow(!openNow)}>
          <Clock size={13} /> Open now
        </button>
        <button type="button" id="filter-phone" className={`chip-button ${withPhone ? 'active' : ''}`} aria-pressed={withPhone} onClick={() => setWithPhone(!withPhone)}>
          <Phone size={13} /> Has phone
        </button>
      </div>

      {origin && (
        <div className="place-origin" id="nearby-origin">
          <MapPin size={16} color="var(--primary)" />
          <div>
            <strong>{origin.label}</strong>
            {origin.approximate && (
              <p className="muted">
                “{origin.searchedFor || query.trim()}” is not on OpenStreetMap, so these results are around {origin.matchedQuery} and may be farther away.
              </p>
            )}
          </div>
        </div>
      )}

      {busy && <p className="notice" role="status" id="nearby-busy">{status === 'locating' ? 'Finding the place…' : 'Searching OpenStreetMap…'}</p>}
      {message && <p className={`notice ${status === 'error' ? 'danger' : 'warning'}`} role={status === 'error' ? 'alert' : 'status'} id="nearby-message">{message}</p>}

      {origin && (status === 'error' || (status === 'done' && !places.length)) && (
        <a className="btn btn-ghost" href={categorySearchUrl(categoryInfo.label, origin.locality || origin.matchedQuery || '')} target="_blank" rel="noopener noreferrer">
          <ExternalLink size={14} /> Search {categoryInfo.label.toLowerCase()} on a public map instead
        </a>
      )}

      {origin && status === 'done' && places.length > 0 && (
        <div id="nearby-map">
          <Suspense fallback={<p className="muted">Loading map…</p>}>
            <OsmMap center={origin} places={shown} selectedId={selectedId} onSelect={id => selectPlace(id, 'map')} />
          </Suspense>
        </div>
      )}

      {filtersHide && (
        <p className="notice warning" role="status" id="nearby-filtered-out">
          None of the {places.length} places found match {[openNow && '“Open now”', withPhone && '“Has phone”'].filter(Boolean).join(' and ')}. Turn the filter off to see them.
        </p>
      )}

      {shown.length > 0 && (
        <div className="place-list" id="place-list">
          {shown.map((place, index) => {
            const phone = place.osmPhone ? place.osmPhone.split(/[;,]/)[0].trim() : '';
            const website = place.osmWebsite ? (/^https?:\/\//i.test(place.osmWebsite) ? place.osmWebsite : `https://${place.osmWebsite}`) : '';
            return (
              <article
                className={`place ${selectedId === place.id ? 'selected' : ''}`}
                key={place.id}
                id={`place-${place.id.replace('/', '-')}`}
                onClick={() => setSelectedId(place.id)}
              >
                <div className="place-index">{index + 1}</div>
                <div className="place-body">
                  <strong>{place.name}</strong>
                  <span className="muted">{[place.type, `${place.distanceKm} km away`].filter(Boolean).join(' · ')}</span>
                  <span>{place.address || 'Address not listed'}</span>
                  <div className="place-badges">
                    {place.hours.state === 'open' && <span className="chip success">Open now{place.hours.until ? ` · until ${place.hours.until}` : ' · 24 hours'}</span>}
                    {place.hours.state === 'closed' && <span className="chip danger">Closed{place.hours.opensAt ? ` · opens ${place.hours.opensAt}` : ''}</span>}
                    {place.newKind === 'opened' && <span className="chip primary">Opened {formatDate(place.openedDate)}</span>}
                    {place.newKind === 'added' && (
                      <span className="chip warning" title="The date it was added to OpenStreetMap. It may have been open for longer.">
                        Added to map {formatDate(place.addedDate)}
                      </span>
                    )}
                  </div>
                  {place.hours.state === 'unknown' && place.openingHours && <span className="fine-print">Hours: {place.openingHours}</span>}
                  {!place.openingHours && <span className="fine-print">Opening hours not listed</span>}
                  {phone ? (
                    <a href={`tel:${phone.replace(/[^\d+]/g, '')}`}><Phone size={13} /> {phone} <span className="muted">(listed on OpenStreetMap, not verified)</span></a>
                  ) : (
                    <span className="fine-print">No phone number listed on OpenStreetMap</span>
                  )}
                  <div className="place-actions">
                    <button type="button" className="btn btn-ghost" onClick={(event) => { event.stopPropagation(); selectPlace(place.id, 'card'); }}>
                      <MapPin size={13} /> Map
                    </button>
                    <a className="btn btn-ghost" href={place.directionsUrl} target="_blank" rel="noopener noreferrer"><Navigation size={13} /> Directions</a>
                    {website && <a className="btn btn-ghost" href={website} target="_blank" rel="noopener noreferrer"><Globe size={13} /> Website</a>}
                    {!phone && <a className="btn btn-ghost" href={place.searchUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} /> Find phone</a>}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {places.length > 0 && (
        <p className="fine-print">
          Up to {MAX_RESULTS} {showingNew ? 'newest' : 'nearest'} places from OpenStreetMap{retrievedAt ? `, ${new Date(retrievedAt).toLocaleString()}` : ''}.
          {showingNew && ' “Opened” is an opening date a mapper entered; “Added to map” only says when the place appeared on OpenStreetMap, not when it opened.'}
          {' '}OpenStreetMap has no ratings or reviews. Check phone numbers yourself before calling.
        </p>
      )}

      <p className="fine-print">
        Searching sends only the place name to free OpenStreetMap services — never your conversation or your phone's location. Needs internet.
      </p>
    </div>
  );
}
