const express = require('express')
const mongoose = require('mongoose')
const Recipe = require('../models/Recipe')
const User = require('../models/User')
const authMiddleware = require('../middleware/authMiddleware')

const router = express.Router()

// Get all recipes
router.get('/', async (req, res) => {
  try {
    const recipes = await Recipe.find().lean()
    res.json(recipes)
  } catch (error) {
    console.error('Get recipes error:', error)
    res.status(500).json({ message: 'Failed to get recipes' })
  }
})

// Get logged-in user's favourite recipes
router.get('/favorites', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .select('favourites')
      .lean()

    if (!user) {
      return res.status(404).json({ message: 'User not found' })
    }

    const recipes = await Recipe.find({
      _id: { $in: user.favourites || [] }
    }).lean()

    res.json(recipes)
  } catch (error) {
    console.error('Get favourites error:', error)
    res.status(500).json({ message: 'Failed to get favourites' })
  }
})

// Add a recipe
router.post('/', authMiddleware, async (req, res) => {
  try {
    const {
      name,
      category,
      time,
      image,
      ingredients,
      instructions,
      difficulty,
      servings
    } = req.body

    const recipe = new Recipe({
      name,
      category,
      time,
      image,
      ingredients,
      instructions,
      difficulty,
      servings,
      user: req.user.id
    })

    await recipe.save()
    res.status(201).json(recipe)
  } catch (error) {
    console.error('Add recipe error:', error)
    res.status(400).json({ message: 'Failed to add recipe' })
  }
})

// Add or remove a favourite
router.post('/:id/favorite', authMiddleware, async (req, res) => {
  try {
    const recipeId = req.params.id

    if (!mongoose.isValidObjectId(recipeId)) {
      return res.status(400).json({ message: 'Invalid recipe ID' })
    }

    const recipeExists = await Recipe.exists({ _id: recipeId })

    if (!recipeExists) {
      return res.status(404).json({ message: 'Recipe not found' })
    }

    const user = await User.findById(req.user.id)

    if (!user) {
      return res.status(404).json({ message: 'User not found' })
    }

    const alreadyFavourite = user.favourites.some(
      (id) => id.toString() === recipeId
    )

    if (alreadyFavourite) {
      user.favourites = user.favourites.filter(
        (id) => id.toString() !== recipeId
      )
    } else {
      user.favourites.push(recipeId)
    }

    await user.save()

    res.json({
      message: alreadyFavourite
        ? 'Removed from favourites'
        : 'Added to favourites',
      isFavourite: !alreadyFavourite
    })
  } catch (error) {
    console.error('Favourite update error:', error)
    res.status(500).json({ message: 'Unable to update favourite' })
  }
})

// Rate a recipe - one rating per user
router.post('/:id/rating', authMiddleware, async (req, res) => {
  try {
    const recipeId = req.params.id
    const ratingValue = Number(req.body.rating)

    if (!mongoose.isValidObjectId(recipeId)) {
      return res.status(400).json({ message: 'Invalid recipe ID' })
    }

    if (!Number.isInteger(ratingValue) || ratingValue < 1 || ratingValue > 5) {
      return res.status(400).json({
        message: 'Rating must be between 1 and 5'
      })
    }

    const recipe = await Recipe.findById(recipeId)

    if (!recipe) {
      return res.status(404).json({ message: 'Recipe not found' })
    }

    const existingRating = recipe.ratings.find(
      (item) => item.user.toString() === req.user.id
    )

    if (existingRating) {
      existingRating.value = ratingValue
    } else {
      recipe.ratings.push({
        user: req.user.id,
        value: ratingValue
      })
    }

    await recipe.save()

    const total = recipe.ratings.reduce(
      (sum, item) => sum + item.value,
      0
    )

    const average = total / recipe.ratings.length

    res.json({
      message: 'Your rating has been saved',
      average: Number(average.toFixed(1)),
      count: recipe.ratings.length,
      userRating: ratingValue,
      ratings: recipe.ratings
    })
  } catch (error) {
    console.error('Recipe rating error:', error)
    res.status(500).json({ message: 'Unable to save rating' })
  }
})

// Update a recipe - owner only
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const {
      name,
      category,
      time,
      image,
      ingredients,
      instructions,
      difficulty,
      servings
    } = req.body

    const recipe = await Recipe.findOneAndUpdate(
      {
        _id: req.params.id,
        user: req.user.id
      },
      {
        name,
        category,
        time,
        image,
        ingredients,
        instructions,
        difficulty,
        servings
      },
      {
        new: true,
        runValidators: true
      }
    )

    if (!recipe) {
      return res.status(404).json({
        message: 'Recipe not found or access denied'
      })
    }

    res.json(recipe)
  } catch (error) {
    console.error('Update recipe error:', error)
    res.status(400).json({ message: 'Failed to update recipe' })
  }
})

// Delete a recipe - owner only
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const recipe = await Recipe.findOneAndDelete({
      _id: req.params.id,
      user: req.user.id
    })

    if (!recipe) {
      return res.status(404).json({
        message: 'Recipe not found or access denied'
      })
    }

    await User.updateMany(
      { favourites: recipe._id },
      { $pull: { favourites: recipe._id } }
    )

    res.json({ message: 'Recipe deleted successfully' })
  } catch (error) {
    console.error('Delete recipe error:', error)
    res.status(400).json({ message: 'Failed to delete recipe' })
  }
})

module.exports = router