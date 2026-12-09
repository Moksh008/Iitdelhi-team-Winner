package `in`.satark.shield

import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.os.Build

/** Android's call-screening role (Android 10+), which lets SatarkCallScreeningService see incoming numbers. */
object CallScreening {
    fun isSupported(context: Context): Boolean =
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
            context.getSystemService(RoleManager::class.java)?.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING) == true

    fun isEnabled(context: Context): Boolean =
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
            context.getSystemService(RoleManager::class.java)?.isRoleHeld(RoleManager.ROLE_CALL_SCREENING) == true

    /** The system dialog asking the user to make Satark the call-screening app, or null if not possible. */
    fun requestIntent(context: Context): Intent? =
        if (isSupported(context)) context.getSystemService(RoleManager::class.java).createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING) else null
}
