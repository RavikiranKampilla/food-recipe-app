
const firebaseAdmin = require('../config/firebaseAdmin')
const User = require('../models/User')

async function authMiddleware(req, res, next) {
  try {
    const header = req.headers.authorization

    if (!header || !header.startsWith('Bearer ')) {
      return res.status(401).json({
        message: 'Please login first'
      })
    }

    const token = header.split(' ')[1]

    // Verify Firebase token using the Firebase Admin Auth instance.
    const decoded = await firebaseAdmin.auth().verifyIdToken(token)

    let user = await User.findOne({
      firebaseUid: decoded.uid
    })

    if (!user) {
      const email = decoded.email?.toLowerCase()

      if (!email) {
        return res.status(401).json({
          message: 'Firebase account has no email address'
        })
      }

      user = await User.findOne({ email })

      if (user) {
        if (decoded.email_verified !== true) {
          return res.status(403).json({
            message: 'Verify your email before linking this account.'
          })
        }

        if (user.firebaseUid && user.firebaseUid !== decoded.uid) {
          return res.status(409).json({
            message: 'This account is already linked to another login.'
          })
        }

        user.firebaseUid = decoded.uid
        user.name = decoded.name || user.name

        await user.save()
      } else {
        user = await User.create({
          name: decoded.name || email.split('@')[0],
          email,
          firebaseUid: decoded.uid
        })
      }
    }

    req.user = {
      id: user._id.toString(),
      email: user.email,
      name: user.name
    }

    req.firebaseAuth = decoded

    next()
  } catch (error) {
    console.error('Authentication error:', error.message)

    return res.status(401).json({
      message: 'Invalid or expired login. Please sign in again.'
    })
  }
}

module.exports = authMiddleware
