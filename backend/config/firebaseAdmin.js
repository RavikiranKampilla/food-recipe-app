
const { initializeApp, getApps, cert } = require('firebase-admin/app')
const { getAuth } = require('firebase-admin/auth')
const path = require('path')
const fs = require('fs')

let serviceAccount

if (process.env.FIREBASE_SERVICE_ACCOUNT) {
  try {
    serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)
  } catch (error) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT contains invalid JSON.'
    )
  }
} else {
  const serviceAccountPath = path.join(__dirname, 'serviceAccountKey.json')

  if (!fs.existsSync(serviceAccountPath)) {
    throw new Error(
      'Firebase credentials are missing. Configure FIREBASE_SERVICE_ACCOUNT.'
    )
  }

  serviceAccount = require(serviceAccountPath)
}

if (serviceAccount.private_key) {
  serviceAccount.private_key =
    serviceAccount.private_key.replace(/\\n/g, '\n')
}

const firebaseApp = getApps().length
  ? getApps()[0]
  : initializeApp({
      credential: cert(serviceAccount)
    })

const firebaseAuth = getAuth(firebaseApp)

// Keep compatibility with existing backend code.
module.exports = {
  auth: () => firebaseAuth,
  deleteUser: (uid) => firebaseAuth.deleteUser(uid)
}
