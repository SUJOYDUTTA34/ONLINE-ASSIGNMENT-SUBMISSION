package edu.scholaris.portal

import android.app.Application
import edu.scholaris.portal.data.repository.AuthRepository
import edu.scholaris.portal.data.repository.PortalRepository

class ScholarisApp : Application() {

    lateinit var authRepository: AuthRepository
        private set

    lateinit var portalRepository: PortalRepository
        private set

    override fun onCreate() {
        super.onCreate()
        authRepository = AuthRepository(this)
        portalRepository = PortalRepository(this)
    }
}
