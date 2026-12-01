
const admin = require('firebase-admin')
const path = require('path')
const fs = require('fs')

let serviceAccount

if (process.env.FIREBASE_SERVICE_ACCOUNT) {
  try {
    serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)
  } catch (error) {
    throw new Error(
      'FIREBASE_SERVICE_ACCOUNT is not valid JSON. Check the Render environment variable.'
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

// Restore newlines in the private key if they were escaped.
if (serviceAccount.private_key) {
  serviceAccount.private_key =
    serviceAccount.private_key.replace(/\\n/g, '\n')
}

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  })
}

module.exports = admin
