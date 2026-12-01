const jwt = require('jsonwebtoken')
const User = require('../models/User')

async function sessionAuthMiddleware(req, res, next) {
  try {
    const header = req.headers.authorization

    if (!header || !header.startsWith('Bearer ')) {
      return res.status(401).json({
        message: 'Please login first'
      })
    }

    const token = header.split(' ')[1]
    const decoded = jwt.verify(token, process.env.JWT_SECRET)

    if (decoded.mfaVerified !== true || !decoded.userId) {
      return res.status(401).json({
        message: 'Login verification required'
      })
    }

    const user = await User.findById(decoded.userId)

    if (!user) {
      return res.status(401).json({
        message: 'User not found'
      })
    }

    req.user = {
      id: user._id.toString(),
      email: user.email,
      name: user.name
    }

    next()

  } catch (error) {
    console.error('Session authentication error:', error.message)

    return res.status(401).json({
      message: 'Invalid or expired session. Please login again.'
    })
  }
}

module.exports = sessionAuthMiddleware