
require('dotenv').config()

const express = require('express')
const mongoose = require('mongoose')
const cors = require('cors')
const { rateLimit } = require('express-rate-limit')

const recipeRoutes = require('./routes/recipeRoutes')
const authRoutes = require('./routes/authRoutes')

const app = express()

// Required because the application runs behind Render's proxy.
app.set('trust proxy', 1)

const allowedOrigins = [
  'http://localhost:5173',
  'https://food-recipe-app-1-cbfl.onrender.com',
  process.env.FRONTEND_URL
].filter(Boolean)

// CORS configuration
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true)
    }

    console.log('Blocked CORS origin:', origin)
    return callback(null, false)
  },
  credentials: true
}))

app.use(express.json({ limit: '1mb' }))

// General limit for authentication endpoints.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    message: 'Too many authentication requests. Please try again later.'
  }
})

// API routes
app.use('/api/auth', authLimiter, authRoutes)
app.use('/api/recipes', recipeRoutes)

// Health routes
app.get('/', (req, res) => {
  res.send('Food Recipe API is running!')
})

app.get('/health', (req, res) => {
  res.json({ status: 'OK' })
})

const PORT = process.env.PORT || 5000

async function startServer() {
  try {
    if (!process.env.MONGO_URI) {
      throw new Error('MONGO_URI is missing')
    }

    if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
      throw new Error('FIREBASE_SERVICE_ACCOUNT is missing')
    }

    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
      throw new Error(
        'JWT_SECRET must be a random value of at least 32 characters'
      )
    }

    await mongoose.connect(process.env.MONGO_URI)

    console.log('MongoDB connected successfully!')

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`)
      console.log('Allowed frontend origins:', allowedOrigins)
    })
  } catch (error) {
    console.error('Server startup failed:', error.message)
    process.exit(1)
  }
}

startServer()
