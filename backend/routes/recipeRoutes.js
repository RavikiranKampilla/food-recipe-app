
const express = require('express')
const mongoose = require('mongoose')
const { GridFSBucket } = require('mongodb')

const Recipe = require('../models/Recipe')
const User = require('../models/User')
const sessionAuthMiddleware = require('../middleware/sessionAuthMiddleware')
const upload = require('../middleware/upload')

const router = express.Router()

// Get all recipes
router.get('/', async (req, res) => {
  try {
    const recipes = await Recipe.find()
      .populate('user', 'name')
      .populate('comments.user', 'name email')
      .populate('comments.replies.user', 'name email')
      .populate('likes', 'name')
      .lean()

    res.json(recipes)
  } catch (error) {
    console.error('Get recipes error:', error)
    res.status(500).json({ message: 'Failed to get recipes' })
  }
})

// Get logged-in user's favourite recipes
router.get('/favorites', sessionAuthMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id)
      .select('favourites')
      .lean()

    if (!user) {
      return res.status(404).json({ message: 'User not found' })
    }

    const recipes = await Recipe.find({
      _id: { $in: user.favourites || [] }
    })
      .populate('user', 'name')
      .populate('comments.user', 'name email')
      .populate('comments.replies.user', 'name email')
      .populate('likes', 'name')
      .lean()

    res.json(recipes)
  } catch (error) {
    console.error('Get favourites error:', error)
    res.status(500).json({ message: 'Failed to get favourites' })
  }
})

// Upload recipe image to MongoDB GridFS
router.post(
  '/images',
  sessionAuthMiddleware,
  upload.single('image'),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          message: 'Please select an image'
        })
      }

      const bucket = new GridFSBucket(mongoose.connection.db, {
        bucketName: 'recipeImages'
      })

      const uploadStream = bucket.openUploadStream(
        req.file.originalname,
        {
          metadata: {
            contentType: req.file.mimetype,
            uploadedBy: req.user.id
          }
        }
      )

      uploadStream.on('error', (error) => {
        console.error('Image upload error:', error)

        if (!res.headersSent) {
          res.status(500).json({
            message: 'Image upload failed'
          })
        }
      })

      uploadStream.on('finish', () => {
        res.status(201).json({
          message: 'Image uploaded successfully',
          image: `/api/recipes/images/${uploadStream.id}`
        })
      })

      uploadStream.end(req.file.buffer)
    } catch (error) {
      console.error('Image upload error:', error)
      res.status(500).json({
        message: 'Image upload failed'
      })
    }
  }
)

// Retrieve recipe image from MongoDB GridFS
router.get('/images/:id', async (req, res) => {
  try {
    const imageId = req.params.id

    if (!mongoose.isValidObjectId(imageId)) {
      return res.status(400).json({
        message: 'Invalid image ID'
      })
    }

    const bucket = new GridFSBucket(mongoose.connection.db, {
      bucketName: 'recipeImages'
    })

    const files = await bucket.find({
      _id: new mongoose.Types.ObjectId(imageId)
    }).toArray()

    if (!files.length) {
      return res.status(404).json({
        message: 'Image not found'
      })
    }

    res.set(
      'Content-Type',
      files[0].metadata?.contentType || 'application/octet-stream'
    )

    res.set('Cache-Control', 'public, max-age=86400')

    bucket.openDownloadStream(files[0]._id).pipe(res)
  } catch (error) {
    console.error('Image retrieval error:', error)

    if (!res.headersSent) {
      res.status(500).json({
        message: 'Unable to retrieve image'
      })
    }
  }
})

// Add a recipe
router.post('/', sessionAuthMiddleware, async (req, res) => {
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

// Get comments for a recipe
router.get('/:id/comments', async (req, res) => {
  try {
    const recipeId = req.params.id

    if (!mongoose.isValidObjectId(recipeId)) {
      return res.status(400).json({
        message: 'Invalid recipe ID'
      })
    }

    const recipe = await Recipe.findById(recipeId)
      .select('comments')
      .populate('comments.user', 'name email')
      .populate('comments.replies.user', 'name email')
      .lean()

    if (!recipe) {
      return res.status(404).json({
        message: 'Recipe not found'
      })
    }

    res.json({
      comments: recipe.comments || []
    })
  } catch (error) {
    console.error('Get comments error:', error)
    res.status(500).json({
      message: 'Failed to get comments'
    })
  }
})

// Add a comment to a recipe
router.post('/:id/comments', sessionAuthMiddleware, async (req, res) => {
  try {
    const recipeId = req.params.id
    const text = req.body.text?.trim()

    if (!mongoose.isValidObjectId(recipeId)) {
      return res.status(400).json({
        message: 'Invalid recipe ID'
      })
    }

    if (!text) {
      return res.status(400).json({
        message: 'Comment cannot be empty'
      })
    }

    if (text.length > 1000) {
      return res.status(400).json({
        message: 'Comment cannot exceed 1000 characters'
      })
    }

    const user = await User.findById(req.user.id)

    if (!user) {
      return res.status(404).json({
        message: 'User not found'
      })
    }

    const recipe = await Recipe.findById(recipeId)

    if (!recipe) {
      return res.status(404).json({
        message: 'Recipe not found'
      })
    }

    recipe.comments.push({
      user: user._id,
      text
    })

    await recipe.save()

    const updatedRecipe = await Recipe.findById(recipeId)
      .select('comments')
      .populate('comments.user', 'name email')
      .populate('comments.replies.user', 'name email')
      .lean()

    const newComment =
      updatedRecipe.comments[updatedRecipe.comments.length - 1]

    res.status(201).json({
      message: 'Comment added successfully',
      comment: newComment
    })
  } catch (error) {
    console.error('Add comment error:', error)
    res.status(500).json({
      message: 'Failed to add comment'
    })
  }
})

// Delete your own comment
router.delete(
  '/:id/comments/:commentId',
  sessionAuthMiddleware,
  async (req, res) => {
    try {
      const { id, commentId } = req.params

      if (
        !mongoose.isValidObjectId(id) ||
        !mongoose.isValidObjectId(commentId)
      ) {
        return res.status(400).json({
          message: 'Invalid ID'
        })
      }

      const recipe = await Recipe.findById(id)

      if (!recipe) {
        return res.status(404).json({
          message: 'Recipe not found'
        })
      }

      const comment = recipe.comments.id(commentId)

      if (!comment) {
        return res.status(404).json({
          message: 'Comment not found'
        })
      }

      if (comment.user.toString() !== req.user.id.toString()) {
        return res.status(403).json({
          message: 'You can only delete your own comments'
        })
      }

      comment.deleteOne()
      await recipe.save()

      res.json({
        message: 'Comment deleted successfully'
      })
    } catch (error) {
      console.error('Delete comment error:', error)
      res.status(500).json({
        message: 'Failed to delete comment'
      })
    }
  }
)

// Add a reply to a comment
router.post(
  '/:id/comments/:commentId/replies',
  sessionAuthMiddleware,
  async (req, res) => {
    try {
      const { id, commentId } = req.params
      const text = req.body.text?.trim()

      if (
        !mongoose.isValidObjectId(id) ||
        !mongoose.isValidObjectId(commentId)
      ) {
        return res.status(400).json({ message: 'Invalid ID' })
      }

      if (!text) {
        return res.status(400).json({ message: 'Reply cannot be empty' })
      }

      if (text.length > 1000) {
        return res.status(400).json({
          message: 'Reply cannot exceed 1000 characters'
        })
      }

      const user = await User.findById(req.user.id)

      if (!user) {
        return res.status(404).json({ message: 'User not found' })
      }

      const recipe = await Recipe.findById(id)

      if (!recipe) {
        return res.status(404).json({ message: 'Recipe not found' })
      }

      const comment = recipe.comments.id(commentId)

      if (!comment) {
        return res.status(404).json({ message: 'Comment not found' })
      }

      comment.replies.push({
        user: user._id,
        text
      })

      await recipe.save()

      const updatedRecipe = await Recipe.findById(id)
        .select('comments')
        .populate('comments.user', 'name email')
        .populate('comments.replies.user', 'name email')
        .lean()

      const updatedComment = updatedRecipe.comments.find(
        (item) => item._id.toString() === commentId
      )

      const newReply = updatedComment.replies[
        updatedComment.replies.length - 1
      ]

      res.status(201).json({
        message: 'Reply added successfully',
        reply: newReply
      })
    } catch (error) {
      console.error('Add reply error:', error)
      res.status(500).json({ message: 'Failed to add reply' })
    }
  }
)

// Delete your own reply
router.delete(
  '/:id/comments/:commentId/replies/:replyId',
  sessionAuthMiddleware,
  async (req, res) => {
    try {
      const { id, commentId, replyId } = req.params

      if (
        !mongoose.isValidObjectId(id) ||
        !mongoose.isValidObjectId(commentId) ||
        !mongoose.isValidObjectId(replyId)
      ) {
        return res.status(400).json({ message: 'Invalid ID' })
      }

      const recipe = await Recipe.findById(id)

      if (!recipe) {
        return res.status(404).json({ message: 'Recipe not found' })
      }

      const comment = recipe.comments.id(commentId)

      if (!comment) {
        return res.status(404).json({ message: 'Comment not found' })
      }

      const reply = comment.replies.id(replyId)

      if (!reply) {
        return res.status(404).json({ message: 'Reply not found' })
      }

      if (reply.user.toString() !== req.user.id.toString()) {
        return res.status(403).json({
          message: 'You can only delete your own replies'
        })
      }

      reply.deleteOne()
      await recipe.save()

      res.json({ message: 'Reply deleted successfully' })
    } catch (error) {
      console.error('Delete reply error:', error)
      res.status(500).json({ message: 'Failed to delete reply' })
    }
  }
)

// Like or unlike a recipe
router.post('/:id/like', sessionAuthMiddleware, async (req, res) => {
  try {
    const recipeId = req.params.id

    if (!mongoose.isValidObjectId(recipeId)) {
      return res.status(400).json({
        message: 'Invalid recipe ID'
      })
    }

    const recipe = await Recipe.findById(recipeId)

    if (!recipe) {
      return res.status(404).json({
        message: 'Recipe not found'
      })
    }

    if (recipe.user.toString() === req.user.id.toString()) {
      return res.status(400).json({
        message: 'You cannot like your own recipe'
      })
    }

    const alreadyLiked = recipe.likes.some(
      (id) => id.toString() === req.user.id.toString()
    )

    if (alreadyLiked) {
      recipe.likes = recipe.likes.filter(
        (id) => id.toString() !== req.user.id.toString()
      )
    } else {
      recipe.likes.push(req.user.id)
    }

    await recipe.save()

    res.json({
      message: alreadyLiked ? 'Like removed' : 'Recipe liked',
      isLiked: !alreadyLiked,
      likes: recipe.likes.length
    })
  } catch (error) {
    console.error('Recipe like error:', error)
    res.status(500).json({
      message: 'Unable to update like'
    })
  }
})

// Add or remove a favourite
router.post('/:id/favorite', sessionAuthMiddleware, async (req, res) => {
  try {
    const recipeId = req.params.id

    if (!mongoose.isValidObjectId(recipeId)) {
      return res.status(400).json({
        message: 'Invalid recipe ID'
      })
    }

    const recipeExists = await Recipe.exists({
      _id: recipeId
    })

    if (!recipeExists) {
      return res.status(404).json({
        message: 'Recipe not found'
      })
    }

    const user = await User.findById(req.user.id)

    if (!user) {
      return res.status(404).json({
        message: 'User not found'
      })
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
    res.status(500).json({
      message: 'Unable to update favourite'
    })
  }
})

// Rate a recipe - one rating per user
router.post('/:id/rating', sessionAuthMiddleware, async (req, res) => {
  try {
    const recipeId = req.params.id
    const ratingValue = Number(req.body.rating)

    if (!mongoose.isValidObjectId(recipeId)) {
      return res.status(400).json({
        message: 'Invalid recipe ID'
      })
    }

    if (
      !Number.isInteger(ratingValue) ||
      ratingValue < 1 ||
      ratingValue > 5
    ) {
      return res.status(400).json({
        message: 'Rating must be between 1 and 5'
      })
    }

    const recipe = await Recipe.findById(recipeId)

    if (!recipe) {
      return res.status(404).json({
        message: 'Recipe not found'
      })
    }

    const existingRating = recipe.ratings.find(
      (item) => item.user.toString() === req.user.id.toString()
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
    res.status(500).json({
      message: 'Unable to save rating'
    })
  }
})

// Update a recipe - owner only
router.put('/:id', sessionAuthMiddleware, async (req, res) => {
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
    res.status(400).json({
      message: 'Failed to update recipe'
    })
  }
})

// Delete a recipe - owner only
router.delete('/:id', sessionAuthMiddleware, async (req, res) => {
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

    res.json({
      message: 'Recipe deleted successfully'
    })
  } catch (error) {
    console.error('Delete recipe error:', error)
    res.status(400).json({
      message: 'Failed to delete recipe'
    })
  }
})

module.exports = router
