
const auth = require('../config/firebaseAdmin')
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

    // Verify Firebase login token
    const decoded = await auth.verifyIdToken(token)

    // Find user in MongoDB
    let user = await User.findOne({
      firebaseUid: decoded.uid
    })

    // Create or link MongoDB user
    if (!user) {
      const email = decoded.email?.toLowerCase()

      if (!email) {
        return res.status(401).json({
          message: 'Firebase account has no email address'
        })
      }

      user = await User.findOne({ email })

      if (user) {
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

    // Make MongoDB user available to protected routes
    req.user = {
      id: user._id.toString(),
      email: user.email,
      name: user.name
    }

    next()

  } catch (error) {
    console.error('Authentication error:', error.message)

    return res.status(401).json({
      message: 'Invalid or expired login. Please sign in again.'
    })
  }
}

module.exports = authMiddleware
