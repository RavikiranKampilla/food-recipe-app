import { useState, useEffect, useMemo, useRef } from 'react'
import axios from 'axios'
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  onAuthStateChanged,
  signOut,
  sendPasswordResetEmail,
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup
} from 'firebase/auth'
import { auth, googleProvider } from './firebase'
import './App.css'

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'
const API_URL = `${BASE_URL}/api/recipes`
const AUTH_URL = `${BASE_URL}/api/auth`

const emptyRecipe = {
  name: '',
  category: 'Breakfast',
  time: '',
  image: '',
  ingredients: '',
  instructions: '',
  difficulty: 'Medium',
  servings: 2
}

function getCookingMinutes(time) {
  const match = String(time || '').match(/\d+/)
  return match ? Number(match[0]) : Number.MAX_SAFE_INTEGER
}

function getRecipeDate(recipe) {
  if (recipe.createdAt) {
    return new Date(recipe.createdAt).getTime()
  }

  return parseInt(recipe._id.substring(0, 8), 16) * 1000
}

function App() {
  const resultsRef = useRef(null)

  const [recipes, setRecipes] = useState([])
  const [favourites, setFavourites] = useState([])
  const pendingFavouriteIds = useRef(new Set())
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [sortBy, setSortBy] = useState('newest')
  const [showFavourites, setShowFavourites] = useState(false)
  const [showMyRecipes, setShowMyRecipes] = useState(false)

  const [selectedRecipe, setSelectedRecipe] = useState(null)

  const [showForm, setShowForm] = useState(false)
  const [editingRecipeId, setEditingRecipeId] = useState(null)
  const [profileOpen, setProfileOpen] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [visibleCount, setVisibleCount] = useState(12)

  const [newRecipe, setNewRecipe] = useState(emptyRecipe)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [ratingLoading, setRatingLoading] = useState(false)
  const [likeLoading, setLikeLoading] = useState(false)
  const [comments, setComments] = useState([])
  const [commentText, setCommentText] = useState('')
  const [commentsLoading, setCommentsLoading] = useState(false)
  const [commentSaving, setCommentSaving] = useState(false)
  const [replyTexts, setReplyTexts] = useState({})
  const [activeReplyCommentId, setActiveReplyCommentId] = useState(null)
  const [replySaving, setReplySaving] = useState(false)
  const [selectedImageFile, setSelectedImageFile] = useState(null)
  const [imagePreview, setImagePreview] = useState('')

  const [toast, setToast] = useState(null)

  const [user, setUser] = useState(null)
  const [twoFactorRequired, setTwoFactorRequired] = useState(false)
  const [twoFactorCode, setTwoFactorCode] = useState('')
  const [twoFactorSetupQr, setTwoFactorSetupQr] = useState('')
  const [twoFactorSetupCode, setTwoFactorSetupCode] = useState('')
  const [showTwoFactorSetup, setShowTwoFactorSetup] = useState(false)
  const [twoFactorLoading, setTwoFactorLoading] = useState(false)
  const [recoveryCode, setRecoveryCode] = useState('')
  const [useRecoveryCode, setUseRecoveryCode] = useState(false)
  const [recoveryCodes, setRecoveryCodes] = useState([])
  const [showRecoveryCodes, setShowRecoveryCodes] = useState(false)
  const [showRegenerateRecovery, setShowRegenerateRecovery] = useState(false)
  const [recoveryVerifyCode, setRecoveryVerifyCode] = useState('')
  const [showDisableTwoFactor, setShowDisableTwoFactor] = useState(false)
  const [disablePassword, setDisablePassword] = useState('')
  const [disableCode, setDisableCode] = useState('')

  const [authMode, setAuthMode] = useState('login')
  const [page, setPage] = useState('home')
  const [returnPage, setReturnPage] = useState('home')
  const [authData, setAuthData] = useState({
    name: '',
    email: '',
    password: ''
  })

  const categories = ['All', 'Breakfast', 'Lunch', 'Dinner', 'Dessert']

  function handleSearchSubmit(e) {
    e.preventDefault()

    resultsRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    })
  }

  useEffect(() => {
    fetchRecipes()
  }, [])

  // Restore an existing app session without starting a new login on page refresh.
  // A pending 2FA challenge is kept in sessionStorage for the current browser tab.
  useEffect(() => {
    let active = true
    let authAttempt = 0
    let firstAuthCallback = true

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      const isInitialCallback = firstAuthCallback
      firstAuthCallback = false

      const currentAttempt = ++authAttempt
      const isCurrent = () => active && currentAttempt === authAttempt

      if (!firebaseUser) {
        localStorage.removeItem('token')
        localStorage.removeItem('user')
        sessionStorage.removeItem('recipebook_2fa_pending')

        if (!isCurrent()) return

        setUser(null)
        setFavourites([])
        setTwoFactorRequired(false)
        setTwoFactorCode('')
        setRecoveryCode('')
        setUseRecoveryCode(false)
        setPage('home')
        return
      }

      const savedToken = localStorage.getItem('token')
      const savedUser = localStorage.getItem('user')

      // First, validate a previously verified RecipeBook session.
      if (savedToken && savedUser) {
        try {
          await axios.get(`${API_URL}/favorites`, {
            headers: { Authorization: `Bearer ${savedToken}` }
          })

          if (!isCurrent()) return

          setUser(JSON.parse(savedUser))
          setTwoFactorRequired(false)
          setTwoFactorCode('')
          setRecoveryCode('')
          setUseRecoveryCode(false)
          sessionStorage.removeItem('recipebook_2fa_pending')
          setPage('home')
          return
        } catch (sessionError) {
          const status = sessionError.response?.status

          if (status === 401 || status === 403) {
            localStorage.removeItem('token')
            localStorage.removeItem('user')
          } else {
            if (!isCurrent()) return

            try {
              setUser(JSON.parse(savedUser))
            } catch {
              setUser(null)
            }

            showToast('Unable to validate your session. Please check your connection.', 'error')
            return
          }
        }
      }

      // Restore an unfinished 2FA challenge only if the user actually started login.
      if (isInitialCallback) {
        const pendingTwoFactor =
          sessionStorage.getItem('recipebook_2fa_pending') === 'true'

        if (pendingTwoFactor) {
          if (!isCurrent()) return
          setTwoFactorRequired(true)
          setPage('two-factor')
          return
        }

        // Firebase may remember a previous login even when RecipeBook has no
        // verified app session. Do not silently start another login on refresh.
        await signOut(auth)
        return
      }

      // This is a new sign-in event, so it is safe to request a RecipeBook session.
      try {
        const firebaseToken = await firebaseUser.getIdToken()
        if (!isCurrent()) return

        await axios.post(`${AUTH_URL}/sync`, {}, {
          headers: { Authorization: `Bearer ${firebaseToken}` }
        })

        const sessionResponse = await axios.post(`${AUTH_URL}/session`, {}, {
          headers: { Authorization: `Bearer ${firebaseToken}` }
        })

        if (!isCurrent()) return

        localStorage.setItem('token', sessionResponse.data.token)
        localStorage.setItem('user', JSON.stringify(sessionResponse.data.user))
        sessionStorage.removeItem('recipebook_2fa_pending')

        setUser(sessionResponse.data.user)
        setTwoFactorRequired(false)
        setTwoFactorCode('')
        setRecoveryCode('')
        setUseRecoveryCode(false)
        setPage('home')
      } catch (error) {
        if (!isCurrent()) return

        if (error.response?.data?.requiresTwoFactor) {
          localStorage.removeItem('token')
          localStorage.removeItem('user')
          sessionStorage.setItem('recipebook_2fa_pending', 'true')

          setUser(null)
          setTwoFactorRequired(true)
          setPage('two-factor')
          return
        }

        console.error('Unable to complete login:', error)
        showToast(
          error.response?.data?.message || 'Unable to load your account. Please sign in again.',
          'error'
        )
        await signOut(auth)
      }
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (user) {
      fetchFavourites()
    } else {
      setFavourites([])
    }
  }, [user])

  useEffect(() => {
    if (page === 'recipe' && selectedRecipe?._id) {
      fetchComments(selectedRecipe._id)
    }
  }, [page, selectedRecipe?._id])

  useEffect(() => {
    setVisibleCount(12)
  }, [search, category, sortBy, showFavourites, showMyRecipes])

  useEffect(() => {
    if (!toast) return

    const timer = setTimeout(() => {
      setToast(null)
    }, 3000)

    return () => clearTimeout(timer)
  }, [toast])

  // Close profile dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (!e.target.closest('.profile-container')) {
        setProfileOpen(false)
      }
    }

    document.addEventListener('click', handleClickOutside)

    return () => {
      document.removeEventListener('click', handleClickOutside)
    }
  }, [])

  function showToast(message, type = 'success') {
    setToast({ message, type })
  }

  // Protected recipe APIs use the app session token, not the Firebase token.
  async function getAppToken() {
    return localStorage.getItem('token')
  }

  // Firebase token is used only for first-factor identity endpoints.
  async function getFirebaseToken() {
    if (!auth.currentUser) return null
    return await auth.currentUser.getIdToken()
  }

  async function handleVerifyTwoFactor(e) {
    e.preventDefault()

    if (useRecoveryCode) {
      if (!recoveryCode.trim()) {
        showToast('Enter one of your recovery codes.', 'error')
        return
      }
    } else if (!/^\d{6}$/.test(twoFactorCode)) {
      showToast('Enter a valid 6-digit authenticator code.', 'error')
      return
    }

    try {
      setTwoFactorLoading(true)
      const firebaseToken = await getFirebaseToken()

      const response = await axios.post(
        `${AUTH_URL}/session`,
        useRecoveryCode
          ? { recoveryCode: recoveryCode.trim() }
          : { code: twoFactorCode },
        {
          headers: {
            Authorization: `Bearer ${firebaseToken}`
          }
        }
      )

      localStorage.setItem('token', response.data.token)
      localStorage.setItem('user', JSON.stringify(response.data.user))
      sessionStorage.removeItem('recipebook_2fa_pending')
      setUser(response.data.user)
      setTwoFactorRequired(false)
      setTwoFactorCode('')
      setRecoveryCode('')
      setUseRecoveryCode(false)
      setPage('home')

      if (useRecoveryCode) {
        showToast(`Login successful. ${response.data.remainingRecoveryCodes} recovery codes remain.`)
      } else {
        showToast('Login successful.')
      }
    } catch (error) {
      showToast(
        error.response?.data?.message || 'Verification failed. Please try again.',
        'error'
      )
    } finally {
      setTwoFactorLoading(false)
    }
  }

  async function handleStartTwoFactorSetup() {
    try {
      setTwoFactorLoading(true)
      const firebaseToken = await getFirebaseToken()

      const response = await axios.post(
        `${AUTH_URL}/2fa/setup`,
        {},
        {
          headers: {
            Authorization: `Bearer ${firebaseToken}`
          }
        }
      )

      setTwoFactorSetupQr(response.data.qrCode)
      setTwoFactorSetupCode('')
      setShowTwoFactorSetup(true)
      setProfileOpen(false)
    } catch (error) {
      showToast(
        error.response?.data?.message || 'Unable to start two-factor setup.',
        'error'
      )
    } finally {
      setTwoFactorLoading(false)
    }
  }

  async function handleEnableTwoFactor(e) {
    e.preventDefault()

    if (!/^\d{6}$/.test(twoFactorSetupCode)) {
      showToast('Enter a valid 6-digit authenticator code.', 'error')
      return
    }

    try {
      setTwoFactorLoading(true)
      const firebaseToken = await getFirebaseToken()

      const response = await axios.post(
        `${AUTH_URL}/2fa/enable`,
        { code: twoFactorSetupCode },
        {
          headers: {
            Authorization: `Bearer ${firebaseToken}`
          }
        }
      )

      const updatedUser = { ...user, totpEnabled: true }
      setUser(updatedUser)
      localStorage.setItem('user', JSON.stringify(updatedUser))
      setShowTwoFactorSetup(false)
      setTwoFactorSetupQr('')
      setTwoFactorSetupCode('')

      // Recovery codes are shown only once.
      setRecoveryCodes(response.data.recoveryCodes || [])
      setShowRecoveryCodes(true)
      showToast('Two-factor authentication enabled.')
    } catch (error) {
      showToast(
        error.response?.data?.message || 'Unable to enable two-factor authentication.',
        'error'
      )
    } finally {
      setTwoFactorLoading(false)
    }
  }

  function closeRecoveryCodes() {
    setShowRecoveryCodes(false)
    setRecoveryCodes([])
  }

  async function handleRegenerateRecoveryCodes(e) {
    e.preventDefault()

    if (!/^\d{6}$/.test(recoveryVerifyCode)) {
      showToast('Enter your 6-digit authenticator code.', 'error')
      return
    }

    try {
      setTwoFactorLoading(true)
      const firebaseToken = await getFirebaseToken()
      const response = await axios.post(
        `${AUTH_URL}/2fa/recovery-codes`,
        { code: recoveryVerifyCode },
        { headers: { Authorization: `Bearer ${firebaseToken}` } }
      )

      setRecoveryCodes(response.data.recoveryCodes || [])
      setShowRegenerateRecovery(false)
      setRecoveryVerifyCode('')
      setShowRecoveryCodes(true)
      setProfileOpen(false)
      showToast('New recovery codes generated. Previous codes are invalid.')
    } catch (error) {
      showToast(
        error.response?.data?.message || 'Unable to generate new recovery codes.',
        'error'
      )
    } finally {
      setTwoFactorLoading(false)
    }
  }

  async function handleDisableTwoFactor(e) {
    e.preventDefault()

    if (!/^\d{6}$/.test(disableCode)) {
      showToast('Enter your 6-digit authenticator code.', 'error')
      return
    }

    const firebaseUser = auth.currentUser
    if (!firebaseUser) {
      showToast('Please sign in again before changing security settings.', 'error')
      return
    }

    try {
      setTwoFactorLoading(true)

      const providers = firebaseUser.providerData.map((provider) => provider.providerId)
      if (providers.includes('password')) {
        if (!disablePassword) {
          showToast('Enter your account password to continue.', 'error')
          return
        }
        const credential = EmailAuthProvider.credential(firebaseUser.email, disablePassword)
        await reauthenticateWithCredential(firebaseUser, credential)
      } else if (providers.includes('google.com')) {
        await reauthenticateWithPopup(firebaseUser, googleProvider)
      } else {
        showToast('Your sign-in provider does not support reauthentication here.', 'error')
        return
      }

      const firebaseToken = await firebaseUser.getIdToken(true)
      const response = await axios.post(
        `${AUTH_URL}/2fa/disable`,
        { code: disableCode },
        { headers: { Authorization: `Bearer ${firebaseToken}` } }
      )

      const updatedUser = { ...user, totpEnabled: false }
      setUser(updatedUser)
      localStorage.setItem('user', JSON.stringify(updatedUser))
      setShowDisableTwoFactor(false)
      setDisablePassword('')
      setDisableCode('')
      setProfileOpen(false)
      showToast(response.data?.message || 'Two-factor authentication disabled.')
    } catch (error) {
      console.error('Disable two-factor error:', error)
      showToast(
        error.response?.data?.message ||
          (error.code === 'auth/wrong-password' || error.code === 'auth/invalid-credential'
            ? 'The password is incorrect.'
            : 'Unable to disable two-factor authentication. Please try again.'),
        'error'
      )
    } finally {
      setTwoFactorLoading(false)
    }
  }

  // Convert stored relative GridFS paths into complete image URLs.
  function getImageSrc(image) {
    if (!image) return ''

    if (/^https?:\/\//i.test(image) || image.startsWith('data:') || image.startsWith('blob:')) {
      return image
    }

    return `${BASE_URL}${image.startsWith('/') ? '' : '/'}${image}`
  }

  function handleImageChange(e) {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      showToast('Please select an image file.', 'error')
      e.target.value = ''
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      showToast('Image must be smaller than 5 MB.', 'error')
      e.target.value = ''
      return
    }

    setSelectedImageFile(file)
    setImagePreview(URL.createObjectURL(file))
  }

  async function uploadRecipeImage(token) {
    if (!selectedImageFile) return newRecipe.image

    const formData = new FormData()
    formData.append('image', selectedImageFile)

    const response = await axios.post(`${API_URL}/images`, formData, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    })

    return response.data.image
  }

  async function fetchRecipes() {
    setLoading(true)

    try {
      const response = await axios.get(API_URL)
      setRecipes(response.data)
    } catch (error) {
      console.error('Error fetching recipes:', error)
      showToast('Unable to load recipes. Please try again.', 'error')
    } finally {
      setLoading(false)
    }
  }

  async function fetchFavourites() {
    const token = await getAppToken()

    if (!token) {
      setFavourites([])
      return
    }

    try {
      const response = await axios.get(`${API_URL}/favorites`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      setFavourites(response.data.map((recipe) => recipe._id))
    } catch (error) {
      console.error('Error fetching favourites:', error)
      showToast('Unable to load favourites.', 'error')
    }
  }

  async function fetchComments(recipeId) {
    setCommentsLoading(true)

    try {
      const response = await axios.get(`${API_URL}/${recipeId}/comments`)
      const recipeComments = response.data.comments || []
      setComments(recipeComments)
    } catch (error) {
      console.error('Error fetching comments:', error)
      showToast('Unable to load comments.', 'error')
    } finally {
      setCommentsLoading(false)
    }
  }

  async function handleAddComment(e) {
    e.preventDefault()

    const text = commentText.trim()
    if (!text) {
      showToast('Please enter a comment.', 'error')
      return
    }

    const token = await getAppToken()
    if (!user || !token || !selectedRecipe) {
      showToast('Please login to add a comment.', 'error')
      return
    }

    setCommentSaving(true)

    try {
      await axios.post(
        `${API_URL}/${selectedRecipe._id}/comments`,
        { text },
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      )

      setCommentText('')
      await fetchComments(selectedRecipe._id)
      showToast('Comment added successfully.')
    } catch (error) {
      console.error('Add comment error:', error)
      showToast(
        error.response?.data?.message || 'Unable to add comment.',
        'error'
      )
    } finally {
      setCommentSaving(false)
    }
  }

  async function handleDeleteComment(commentId) {
    if (!selectedRecipe) return

    const token = await getAppToken()
    if (!user || !token) {
      showToast('Please login to delete your comment.', 'error')
      return
    }

    try {
      await axios.delete(
        `${API_URL}/${selectedRecipe._id}/comments/${commentId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      )

      await fetchComments(selectedRecipe._id)
      showToast('Comment deleted successfully.')
    } catch (error) {
      console.error('Delete comment error:', error)
      showToast(
        error.response?.data?.message || 'Unable to delete comment.',
        'error'
      )
    }
  }

  async function handleAddReply(e, commentId) {
    e.preventDefault()

    const text = (replyTexts[commentId] || '').trim()
    if (!text) {
      showToast('Please enter a reply.', 'error')
      return
    }

    const token = await getAppToken()
    if (!user || !token || !selectedRecipe) {
      showToast('Please login to reply.', 'error')
      return
    }

    setReplySaving(true)

    try {
      await axios.post(
        `${API_URL}/${selectedRecipe._id}/comments/${commentId}/replies`,
        { text },
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      )

      setReplyTexts((previous) => ({ ...previous, [commentId]: '' }))
      setActiveReplyCommentId(null)
      await fetchComments(selectedRecipe._id)
      showToast('Reply added successfully.')
    } catch (error) {
      console.error('Add reply error:', error)
      showToast(
        error.response?.data?.message || 'Unable to add reply.',
        'error'
      )
    } finally {
      setReplySaving(false)
    }
  }

  async function handleDeleteReply(commentId, replyId) {
    if (!selectedRecipe) return

    const token = await getAppToken()
    if (!user || !token) {
      showToast('Please login to delete your reply.', 'error')
      return
    }

    try {
      await axios.delete(
        `${API_URL}/${selectedRecipe._id}/comments/${commentId}/replies/${replyId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      )

      await fetchComments(selectedRecipe._id)
      showToast('Reply deleted successfully.')
    } catch (error) {
      console.error('Delete reply error:', error)
      showToast(
        error.response?.data?.message || 'Unable to delete reply.',
        'error'
      )
    }
  }

  function isReplyOwner(reply) {
    if (!user || !reply?.user) return false

    const replyUserId =
      typeof reply.user === 'object'
        ? reply.user._id || reply.user.id
        : reply.user

    return String(replyUserId) === String(user.id)
  }

  function isCommentOwner(comment) {
    if (!user || !comment.user) return false

    const commentUserId =
      typeof comment.user === 'object'
        ? comment.user._id
        : comment.user

    return String(commentUserId) === String(user.id)
  }

  function isFavourite(recipeId) {
    return favourites.includes(recipeId)
  }

  // Supports likes stored as either user IDs or populated user objects.
  function getLikeUserId(like) {
    return like && typeof like === 'object' ? like._id || like.id : like
  }

  function isLiked(recipe) {
    if (!user || !recipe) return false

    return (recipe.likes || []).some(
      (like) => String(getLikeUserId(like)) === String(user.id)
    )
  }

  function getLikeCount(recipe) {
    return Array.isArray(recipe?.likes) ? recipe.likes.length : 0
  }

  async function handleToggleLike(recipe) {
    if (!user) {
      showToast('Please login to like recipes.', 'error')
      return
    }

    if (isOwner(recipe)) {
      showToast('You cannot like your own recipe.', 'error')
      return
    }

    if (likeLoading) return

    const token = await getAppToken()
    if (!token) {
      showToast('Please login again to like this recipe.', 'error')
      return
    }

    setLikeLoading(true)

    try {
      const response = await axios.post(
        `${API_URL}/${recipe._id}/like`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      )

      const updatedLikes = response.data.likes

      // The API may return either the likes array or only the count.
      // When it returns a count, update the current user's like locally.
      setRecipes((previous) =>
        previous.map((item) => {
          if (item._id !== recipe._id) return item

          let likes = Array.isArray(item.likes) ? [...item.likes] : []
          const alreadyLiked = likes.some(
            (like) => String(getLikeUserId(like)) === String(user.id)
          )

          if (Array.isArray(updatedLikes)) {
            likes = updatedLikes
          } else if (response.data.isLiked && !alreadyLiked) {
            likes.push(user.id)
          } else if (!response.data.isLiked && alreadyLiked) {
            likes = likes.filter(
              (like) => String(getLikeUserId(like)) !== String(user.id)
            )
          }

          return { ...item, likes }
        })
      )

      if (selectedRecipe?._id === recipe._id) {
        setSelectedRecipe((previous) => {
          if (!previous) return previous

          let likes = Array.isArray(previous.likes) ? [...previous.likes] : []
          const alreadyLiked = likes.some(
            (like) => String(getLikeUserId(like)) === String(user.id)
          )

          if (Array.isArray(updatedLikes)) {
            likes = updatedLikes
          } else if (response.data.isLiked && !alreadyLiked) {
            likes.push(user.id)
          } else if (!response.data.isLiked && alreadyLiked) {
            likes = likes.filter(
              (like) => String(getLikeUserId(like)) !== String(user.id)
            )
          }

          return { ...previous, likes }
        })
      }

      showToast(response.data.message || (response.data.isLiked ? 'Recipe liked.' : 'Like removed.'))
    } catch (error) {
      console.error('Like error:', error)
      showToast(
        error.response?.data?.message || 'Unable to update like.',
        'error'
      )
    } finally {
      setLikeLoading(false)
    }
  }

  function getAverageRating(recipe) {
    const ratings = recipe.ratings || []

    if (ratings.length === 0) return 'No ratings yet'

    const total = ratings.reduce((sum, item) => sum + item.value, 0)
    return (total / ratings.length).toFixed(1)
  }

  function getUserRating(recipe) {
    if (!user) return 0

    const rating = (recipe.ratings || []).find(
      (item) => String(item.user) === String(user.id) ||
        String(item.user?._id) === String(user.id)
    )

    return rating ? rating.value : 0
  }

  async function handleToggleFavourite(recipeId) {
    if (!user) {
      showToast('Please login to save favourite recipes.', 'error')
      return
    }

    // Prevent duplicate requests for the same recipe.
    if (pendingFavouriteIds.current.has(recipeId)) return
    pendingFavouriteIds.current.add(recipeId)

    const token = await getAppToken()
    if (!token) {
      pendingFavouriteIds.current.delete(recipeId)
      showToast('Please login again to save favourite recipes.', 'error')
      return
    }

    const wasFavourite = favourites.includes(recipeId)

    // Update the heart immediately; revert it if the server rejects the change.
    setFavourites((previous) =>
      wasFavourite
        ? previous.filter((id) => id !== recipeId)
        : [...previous, recipeId]
    )

    try {
      const response = await axios.post(
        `${API_URL}/${recipeId}/favorite`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      )

      // Use the server's final state as the source of truth.
      setFavourites((previous) => {
        const withoutRecipe = previous.filter((id) => id !== recipeId)
        return response.data.isFavourite
          ? [...withoutRecipe, recipeId]
          : withoutRecipe
      })

      showToast(response.data.message)
    } catch (error) {
      console.error('Favourite error:', error)

      // Roll back the optimistic change if the request fails.
      setFavourites((previous) => {
        const withoutRecipe = previous.filter((id) => id !== recipeId)
        return wasFavourite ? [...withoutRecipe, recipeId] : withoutRecipe
      })

      showToast(
        error.response?.data?.message || 'Unable to update favourite.',
        'error'
      )
    } finally {
      pendingFavouriteIds.current.delete(recipeId)
    }
  }

  async function handleRating(recipeId, rating) {
    const token = await getAppToken()

    if (!user || !token) {
      showToast('Please login to rate recipes.', 'error')
      return
    }

    setRatingLoading(true)

    try {
      const response = await axios.post(
        `${API_URL}/${recipeId}/rating`,
        { rating },
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      )

      setRecipes((previous) =>
        previous.map((recipe) =>
          recipe._id === recipeId
            ? { ...recipe, ratings: response.data.ratings }
            : recipe
        )
      )

      if (selectedRecipe?._id === recipeId) {
        setSelectedRecipe((previous) => ({
          ...previous,
          ratings: response.data.ratings
        }))
      }

      showToast('Your rating has been saved.')
    } catch (error) {
      console.error('Rating error:', error)
      showToast(
        error.response?.data?.message || 'Unable to save rating.',
        'error'
      )
    } finally {
      setRatingLoading(false)
    }
  }

  async function handleAuth(e) {
    e.preventDefault()

    try {
      if (authMode === 'register') {
        const result = await createUserWithEmailAndPassword(
          auth,
          authData.email.trim(),
          authData.password
        )

        await updateProfile(result.user, {
          displayName: authData.name.trim()
        })

        showToast('Account created successfully.')
      } else {
        await signInWithEmailAndPassword(
          auth,
          authData.email.trim(),
          authData.password
        )

      }

      setAuthData({
        name: '',
        email: '',
        password: ''
      })
    } catch (error) {
      console.error('Authentication error:', error)

      const messages = {
        'auth/email-already-in-use': 'This email is already registered.',
        'auth/invalid-email': 'Please enter a valid email address.',
        'auth/weak-password': 'Password must contain at least 6 characters.',
        'auth/invalid-credential': 'Email or password is incorrect.',
        'auth/user-disabled': 'This account has been disabled.',
        'auth/too-many-requests': 'Too many attempts. Please try again later.'
      }

      showToast(messages[error.code] || 'Unable to sign in. Please try again.', 'error')
    }
  }

  async function handleGoogleLogin() {
    try {
      // Firebase sign-in triggers the auth listener, which completes
      // RecipeBook session creation or requests the second-factor code.
      await signInWithPopup(auth, googleProvider)
    } catch (error) {
      console.error('Google login error:', error)

      if (error.code === 'auth/popup-closed-by-user') {
        showToast('Google sign-in was cancelled.', 'error')
      } else {
        showToast('Google sign-in failed. Please try again.', 'error')
      }
    }
  }

  // Send a password reset email for the currently signed-in user.
  async function handleChangePassword() {
    if (!user?.email) {
      showToast('Unable to find your email address.', 'error')
      return
    }

    try {
      await sendPasswordResetEmail(auth, user.email)
      setProfileOpen(false)
      showToast('Password reset link sent to your email.')
    } catch (error) {
      console.error('Password reset error:', error)
      showToast('Unable to send reset email. Please try again.', 'error')
    }
  }

  // Send a password reset email from the login page.
  async function handleForgotPassword() {
    const email = authData.email.trim()

    if (!email) {
      showToast('Please enter your email address first.', 'error')
      return
    }

    try {
      await sendPasswordResetEmail(auth, email)
      showToast('If an account exists with this email, a password reset link will be sent.',
      'success')
    } catch (error) {
      console.error('Forgot password error:', error)
      showToast('Unable to send reset email. Check the email and try again.', 'error')
    }
  }

  function handleAuthChange(e) {
    setAuthData({
      ...authData,
      [e.target.name]: e.target.value
    })
  }

  async function handleLogout() {
    try {
      await signOut(auth)

      localStorage.removeItem('token')
      localStorage.removeItem('user')
      sessionStorage.removeItem('recipebook_2fa_pending')

      setUser(null)
      setTwoFactorRequired(false)
      setTwoFactorCode('')
      setRecoveryCode('')
      setUseRecoveryCode(false)
      setShowDisableTwoFactor(false)
      setDisablePassword('')
      setDisableCode('')
      setFavourites([])
      setShowForm(false)
      setSelectedRecipe(null)
      setEditingRecipeId(null)
      setProfileOpen(false)
      setShowFavourites(false)
      setShowMyRecipes(false)
      setReturnPage('home')
      setPage('home')

      showToast('You have logged out.')
    } catch (error) {
      console.error('Logout error:', error)
      showToast('Unable to log out. Please try again.', 'error')
    }
  }

  function isOwner(recipe) {
    if (!user || !recipe.user) return false

    const recipeUser =
      typeof recipe.user === 'object'
        ? recipe.user._id
        : recipe.user

    return String(recipeUser) === String(user.id)
  }

  const filteredRecipes = useMemo(() => {
    const searchText = search.toLowerCase().trim()

    let result = recipes.filter((recipe) => {
      const matchesSearch =
        (recipe.name || '').toLowerCase().includes(searchText)

      const matchesCategory =
        category === 'All' || recipe.category === category

      const matchesFavourite =
        !showFavourites || favourites.includes(recipe._id)

      const matchesMyRecipes =
        !showMyRecipes || isOwner(recipe)

      return (
        matchesSearch &&
        matchesCategory &&
        matchesFavourite &&
        matchesMyRecipes
      )
    })

    result = [...result]

    if (sortBy === 'newest') {
      result.sort((a, b) => getRecipeDate(b) - getRecipeDate(a))
    } else if (sortBy === 'shortest') {
      result.sort(
        (a, b) => getCookingMinutes(a.time) - getCookingMinutes(b.time)
      )
    } else if (sortBy === 'longest') {
      result.sort(
        (a, b) => getCookingMinutes(b.time) - getCookingMinutes(a.time)
      )
    }

    return result
  }, [
    recipes,
    search,
    category,
    sortBy,
    showFavourites,
    showMyRecipes,
    favourites,
    user
  ])

  function handleInputChange(e) {
    const { name, value } = e.target

    setNewRecipe({
      ...newRecipe,
      [name]: value
    })
  }

  async function handleAddRecipe(e) {
    e.preventDefault()

    const ingredients = newRecipe.ingredients
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item !== '')

    if (ingredients.length === 0) {
      showToast('Please enter at least one ingredient.', 'error')
      return
    }

    if (!newRecipe.instructions.trim()) {
      showToast('Please enter cooking instructions.', 'error')
      return
    }

    if (Number(newRecipe.servings) < 1) {
      showToast('Servings must be at least 1.', 'error')
      return
    }

    const token = await getAppToken()

    if (!token) {
      showToast('Please login again before saving your recipe.', 'error')
      return
    }

    setSaving(true)

    try {
      const image = await uploadRecipeImage(token)

      const recipe = {
        ...newRecipe,
        image,
        name: newRecipe.name.trim(),
        time: newRecipe.time.trim(),
        instructions: newRecipe.instructions.trim(),
        servings: Number(newRecipe.servings),
        ingredients
      }

      const config = {
        headers: {
          Authorization: `Bearer ${token}`
        }
      }

      if (editingRecipeId) {
        await axios.put(
          `${API_URL}/${editingRecipeId}`,
          recipe,
          config
        )

        showToast('Recipe updated successfully.')
      } else {
        await axios.post(API_URL, recipe, config)
        showToast('Recipe added successfully.')
      }

      setNewRecipe(emptyRecipe)
      setSelectedImageFile(null)
      setImagePreview('')
      setEditingRecipeId(null)
      setShowForm(false)
      setPage(returnPage)

      await fetchRecipes()
    } catch (error) {
      console.error('Error saving recipe:', error)
      showToast(
        error.response?.data?.message || 'Unable to save recipe.',
        'error'
      )
    } finally {
      setSaving(false)
    }
  }

  function handleEditRecipe(recipe) {
    if (!isOwner(recipe)) return

    setNewRecipe({
      name: recipe.name || '',
      category: recipe.category || 'Breakfast',
      time: recipe.time || '',
      image: recipe.image || '',
      ingredients: (recipe.ingredients || []).join(', '),
      instructions: recipe.instructions || '',
      difficulty: recipe.difficulty || 'Medium',
      servings: recipe.servings || 2
    })

    setSelectedImageFile(null)
    setImagePreview(getImageSrc(recipe.image))
    setEditingRecipeId(recipe._id)
    setSelectedRecipe(null)
    setReturnPage(page === 'recipe' ? returnPage : page)
    setShowForm(true)
    setPage('add')
  }

  async function handleDeleteRecipe(id) {
    const confirmed = window.confirm(
      'Are you sure you want to delete this recipe?'
    )

    if (!confirmed) return

    const token = await getAppToken()

    try {
      await axios.delete(`${API_URL}/${id}`, {
        headers: {
          Authorization: `Bearer ${token}`
        }
      })

      setRecipes((previous) =>
        previous.filter((recipe) => recipe._id !== id)
      )

      setFavourites((previous) =>
        previous.filter((recipeId) => recipeId !== id)
      )

      if (selectedRecipe?._id === id) {
        setSelectedRecipe(null)
        setPage(returnPage)
      }

      showToast('Recipe deleted successfully.')
    } catch (error) {
      console.error('Delete error:', error)
      showToast(
        error.response?.data?.message || 'Unable to delete recipe.',
        'error'
      )
    }
  }

  function handleCancelForm() {
    setShowForm(false)
    setEditingRecipeId(null)
    setNewRecipe(emptyRecipe)
    setSelectedImageFile(null)
    setImagePreview('')
    setPage(returnPage)
  }

  function handleDeleteAccount() {
    setProfileOpen(false)
    setShowDeleteConfirm(true)
  }

  async function confirmDeleteAccount() {
    try {
      const firebaseToken = await getFirebaseToken()
      const appToken = await getAppToken()

      if (!firebaseToken || !appToken) {
        showToast('Please sign in again before deleting your account.', 'error')
        return
      }

      await axios.delete(`${AUTH_URL}/delete-account`, {
        headers: {
          Authorization: `Bearer ${firebaseToken}`,
          'X-App-Session': appToken
        }
      })

      setShowDeleteConfirm(false)
      handleLogout()
      await fetchRecipes()
      showToast('Account deleted successfully.')
    } catch (error) {
      showToast(
        error.response?.data?.message || 'Unable to delete account.',
        'error'
      )
    }
  }

  function renderRating(recipe) {
    const currentRating = getUserRating(recipe)

    return (
      <div className="rating-area">
        <p className="average-rating">
          ★ {getAverageRating(recipe)}
          {recipe.ratings?.length > 0 &&
            ` (${recipe.ratings.length} ratings)`}
        </p>

        {user ? (
          <div className="rating-input">
            <span>Your rating:</span>

            <div className="rating-stars">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  disabled={ratingLoading}
                  className={star <= currentRating ? 'selected' : ''}
                  onClick={() => handleRating(recipe._id, star)}
                  aria-label={`Rate ${star} out of 5`}
                >
                  ★
                </button>
              ))}
            </div>
          </div>
        ) : (
          <p className="rating-hint">Login to rate this recipe.</p>
        )}
      </div>
    )
  }

  return (
    <div className="app">
      {toast && (
        <div className={`toast-message ${toast.type}`}>
          {toast.message}
        </div>
      )}

      {showDeleteConfirm && (
        <div className="confirm-overlay">
          <div
            className="confirm-box"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-confirm-title"
          >
            <h2 id="delete-confirm-title">Delete Account?</h2>
            <p>
              Are you sure you want to permanently delete your account and
              all your recipes? This action cannot be undone.
            </p>

            <div className="confirm-buttons">
              <button
                type="button"
                className="cancel-button"
                onClick={() => setShowDeleteConfirm(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="confirm-delete-button"
                onClick={confirmDeleteAccount}
              >
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}

      <nav className="navbar">
        <button className="brand" type="button" onClick={() => {
          setPage('home')
          setReturnPage('home')
          setSelectedRecipe(null)
          setShowForm(false)
          setShowFavourites(false)
          setShowMyRecipes(false)
          setAuthMode('login')
        }}>
          <span className="brand-mark">R</span>
          <span>RecipeBook</span>
        </button>

        <div className="nav-actions">
          <button className="nav-link" onClick={() => {
            setPage('home')
            setShowFavourites(false)
            setShowMyRecipes(false)
            setSelectedRecipe(null)
          }}>Explore</button>

          {user ? (
            <>
              <button className="primary-button nav-add" onClick={() => {
                setReturnPage(['home', 'my-recipes', 'favourites'].includes(page) ? page : 'home')
                setNewRecipe(emptyRecipe)
                setSelectedImageFile(null)
                setImagePreview('')
                setEditingRecipeId(null)
                setShowForm(true)
                setPage('add')
              }}>+ Add recipe</button>

              <div className="profile-container">
                <button className="profile-icon" onClick={() => setProfileOpen(!profileOpen)}>
                  {(user.name || user.email || 'U').charAt(0).toUpperCase()}
                </button>
                {profileOpen && (
                  <div className="profile-menu">
                    <h3>{user.name}</h3>
                    <p>{user.email}</p>
                    <button onClick={() => {
                      setShowMyRecipes(true)
                      setShowFavourites(false)
                      setPage('my-recipes')
                      setProfileOpen(false)
                    }}>My recipes</button>
                    <button onClick={() => {
                      setShowFavourites(true)
                      setShowMyRecipes(false)
                      setPage('favourites')
                      setProfileOpen(false)
                    }}>Favourites</button>
                    <button onClick={() => {
                      setShowMyRecipes(false)
                      setShowFavourites(false)
                      setPage('home')
                      setProfileOpen(false)
                    }}>All recipes</button>
                    <p className="two-factor-status">
                      Two-factor authentication: <strong>{user.totpEnabled ? 'Enabled' : 'Disabled'}</strong>
                    </p>
                    {!user.totpEnabled && (
                      <button onClick={handleStartTwoFactorSetup} disabled={twoFactorLoading}>
                        Enable two-factor authentication
                      </button>
                    )}
                    {user.totpEnabled && (
                      <>
                        <button onClick={() => {
                          setRecoveryVerifyCode('')
                          setShowRegenerateRecovery(true)
                          setProfileOpen(false)
                        }}>
                          Generate new recovery codes
                        </button>
                        <button className="delete-account-button" onClick={() => {
                          setDisablePassword('')
                          setDisableCode('')
                          setShowDisableTwoFactor(true)
                          setProfileOpen(false)
                        }}>
                          Disable two-factor authentication
                        </button>
                      </>
                    )}
                    <button onClick={handleChangePassword}>Change password</button>
                    <button className="delete-account-button" onClick={handleDeleteAccount}>Delete account</button>
                    <button onClick={handleLogout}>Log out</button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <button className="nav-link" onClick={() => {
                setAuthMode('login')
                setPage('auth')
              }}>Log in</button>
              <button className="primary-button" onClick={() => {
                setAuthMode('register')
                setPage('auth')
              }}>Create account</button>
            </>
          )}
        </div>
      </nav>

      {showDisableTwoFactor && (
        <div className="confirm-overlay">
          <div className="confirm-box two-factor-box" role="dialog" aria-modal="true">
            <h2>Disable two-factor authentication?</h2>
            <p>
              This will remove the extra verification step from your account and invalidate all unused recovery codes.
              Confirm your identity before continuing.
            </p>
            <form onSubmit={handleDisableTwoFactor}>
              {auth.currentUser?.providerData.some((provider) => provider.providerId === 'password') && (
                <label>
                  Account password
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={disablePassword}
                    onChange={(e) => setDisablePassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                  />
                </label>
              )}
              {auth.currentUser?.providerData.some((provider) => provider.providerId === 'google.com') &&
                !auth.currentUser?.providerData.some((provider) => provider.providerId === 'password') && (
                  <p>You will be asked to confirm your Google account in a popup.</p>
                )}
              <label>
                Authenticator code
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength="6"
                  value={disableCode}
                  onChange={(e) => setDisableCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit code"
                  required
                />
              </label>
              <div className="confirm-buttons">
                <button
                  type="button"
                  className="cancel-button"
                  onClick={() => {
                    setShowDisableTwoFactor(false)
                    setDisablePassword('')
                    setDisableCode('')
                  }}
                >Cancel</button>
                <button type="submit" className="primary-button" disabled={twoFactorLoading}>
                  {twoFactorLoading ? 'Disabling...' : 'Confirm and disable'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showRegenerateRecovery && (
        <div className="confirm-overlay">
          <div className="confirm-box two-factor-box" role="dialog" aria-modal="true">
            <h2>Generate new recovery codes</h2>
            <p>Enter your current Google Authenticator code. All previously generated recovery codes will stop working.</p>
            <form onSubmit={handleRegenerateRecoveryCodes}>
              <label>
                Authenticator code
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength="6"
                  value={recoveryVerifyCode}
                  onChange={(e) => setRecoveryVerifyCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit code"
                  required
                />
              </label>
              <div className="confirm-buttons">
                <button type="button" className="cancel-button" onClick={() => setShowRegenerateRecovery(false)}>
                  Cancel
                </button>
                <button type="submit" className="primary-button" disabled={twoFactorLoading}>
                  {twoFactorLoading ? 'Generating...' : 'Generate codes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showRecoveryCodes && (
        <div className="confirm-overlay">
          <div className="confirm-box two-factor-box" role="dialog" aria-modal="true">
            <h2>Save your recovery codes</h2>
            <p>
              Store these codes somewhere safe. Each code can be used only once
              if you cannot access Google Authenticator. They will not be shown again.
            </p>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
              gap: '10px',
              margin: '18px 0',
              padding: '16px',
              background: '#f7f3ed',
              borderRadius: '10px'
            }}>
              {recoveryCodes.map((code) => (
                <code key={code} style={{ fontSize: '14px', fontWeight: 700, textAlign: 'center' }}>
                  {code}
                </code>
              ))}
            </div>
            <p><strong>Important:</strong> Save all codes before closing this window.</p>
            <div className="confirm-buttons">
              <button
                type="button"
                className="primary-button"
                onClick={closeRecoveryCodes}
                disabled={recoveryCodes.length === 0}
              >
                I have saved my codes
              </button>
            </div>
          </div>
        </div>
      )}

      {showTwoFactorSetup && (
        <div className="confirm-overlay">
          <div className="confirm-box two-factor-box" role="dialog" aria-modal="true">
            <h2>Set up two-factor authentication</h2>
            <p>Scan this QR code with Google Authenticator, then enter the 6-digit code shown in the app.</p>
            {twoFactorSetupQr && (
              <img
                src={twoFactorSetupQr}
                alt="Google Authenticator setup QR code"
                style={{ display: 'block', width: '220px', maxWidth: '100%', margin: '16px auto' }}
              />
            )}
            <form onSubmit={handleEnableTwoFactor}>
              <label>
                Authenticator code
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength="6"
                  value={twoFactorSetupCode}
                  onChange={(e) => setTwoFactorSetupCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit code"
                  required
                />
              </label>
              <div className="confirm-buttons">
                <button
                  type="button"
                  className="cancel-button"
                  onClick={() => {
                    setShowTwoFactorSetup(false)
                    setTwoFactorSetupQr('')
                    setTwoFactorSetupCode('')
                  }}
                >
                  Cancel
                </button>
                <button type="submit" className="primary-button" disabled={twoFactorLoading}>
                  {twoFactorLoading ? 'Verifying...' : 'Verify and enable'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {page === 'two-factor' && twoFactorRequired && (
        <main className="auth-page two-factor-page">
          <section className="auth-panel two-factor-panel">
            <form className="auth-form two-factor-form" onSubmit={handleVerifyTwoFactor}>
              <span className="eyebrow">SECOND STEP</span>
              <h2>Two-factor verification</h2>
              <p className="form-intro">
                {useRecoveryCode
                  ? 'Enter one of the recovery codes you saved when enabling two-factor authentication.'
                  : 'Enter the 6-digit code from Google Authenticator to continue to RecipeBook.'}
              </p>
              <label>
                {useRecoveryCode ? 'Recovery code' : 'Authentication code'}
                <input
                  type="text"
                  inputMode={useRecoveryCode ? 'text' : 'numeric'}
                  autoComplete="one-time-code"
                  maxLength={useRecoveryCode ? 10 : 6}
                  value={useRecoveryCode ? recoveryCode : twoFactorCode}
                  onChange={(e) => useRecoveryCode
                    ? setRecoveryCode(e.target.value.toUpperCase().replace(/[^A-F0-9]/g, '').slice(0, 10))
                    : setTwoFactorCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder={useRecoveryCode ? 'Enter 10-character code' : 'Enter 6-digit code'}
                  required
                />
              </label>
              <button className="primary-button full-button" type="submit" disabled={twoFactorLoading}>
                {twoFactorLoading ? 'Verifying...' : useRecoveryCode ? 'Use recovery code' : 'Verify and continue'}
              </button>
              <button
                className="back-link"
                type="button"
                onClick={() => {
                  setUseRecoveryCode(!useRecoveryCode)
                  setTwoFactorCode('')
                  setRecoveryCode('')
                }}
              >
                {useRecoveryCode ? 'Use authenticator code instead' : 'Use a recovery code instead'}
              </button>
              <button
                className="back-link"
                type="button"
                onClick={async () => {
                  await signOut(auth)
                  setTwoFactorRequired(false)
                  setTwoFactorCode('')
                  setRecoveryCode('')
                  setUseRecoveryCode(false)
                  localStorage.removeItem('token')
                  localStorage.removeItem('user')
                  sessionStorage.removeItem('recipebook_2fa_pending')
                  setPage('auth')
                }}
              >
                Back to login
              </button>
            </form>
          </section>
        </main>
      )}

      {page === 'auth' && (
        <main className="auth-page">
          <section className="auth-visual auth-visual-modern">
            <div className="auth-visual-content auth-simple-content">
              <span className="auth-brand-mark">R</span>
              <span className="auth-side-label">RECIPEBOOK</span>
              <h1>Recipes, <em>made simple.</em></h1>
              <p>Discover new dishes, keep the recipes you love, and share your own creations.</p>
              <div className="auth-side-tags">
                <span>DISCOVER</span><i /> <span>SAVE</span><i /> <span>SHARE</span>
              </div>
            </div>
            <div className="auth-decor-circle auth-decor-one" aria-hidden="true" />
            <div className="auth-decor-circle auth-decor-two" aria-hidden="true" />
          </section>
          <section className="auth-panel">
            <form className="auth-form" onSubmit={handleAuth}>
              <span className="eyebrow">{authMode === 'login' ? 'WELCOME BACK' : 'JOIN THE COMMUNITY'}</span>
              <h2>{authMode === 'login' ? 'Log in to RecipeBook' : 'Create your account'}</h2>
              <p className="form-intro">{authMode === 'login' ? 'Your next favourite recipe is waiting.' : 'Save recipes and share your cooking ideas.'}</p>

              {authMode === 'register' && (
                <label>
                  Your name
                  <input type="text" name="name" placeholder="Enter your name" value={authData.name} onChange={handleAuthChange} required />
                </label>
              )}
              <label>
                Email address
                <input type="email" name="email" placeholder="you@example.com" value={authData.email} onChange={handleAuthChange} required />
              </label>
              <label>
                Password
                <input type="password" name="password" placeholder="At least 6 characters" value={authData.password} onChange={handleAuthChange} minLength="6" required />
              </label>
              {authMode === 'login' && (
                <div className="forgot-password">
                  <button type="button" onClick={handleForgotPassword}>
                    Forgot password?
                  </button>
                </div>
              )}
              <button className="primary-button full-button" type="submit">
                {authMode === 'login' ? 'Log in' : 'Create account'}
              </button>
              <div className="auth-divider"><span>or continue with</span></div>
              <button className="google-button full-button" type="button" onClick={handleGoogleLogin}>
                <span className="google-g">G</span> Continue with Google
              </button>
              <p className="auth-switch">
                {authMode === 'login' ? "Don't have an account?" : 'Already have an account?'}
                <button type="button" onClick={() => setAuthMode(authMode === 'login' ? 'register' : 'login')}>
                  {authMode === 'login' ? 'Sign up' : 'Log in'}
                </button>
              </p>
              <button className="back-link" type="button" onClick={() => setPage('home')}>← Back to exploring recipes</button>
            </form>
          </section>
        </main>
      )}

      {page === 'add' && user && showForm && (
        <main className="editor-page">
          <div className="page-heading">
            <button className="back-link" onClick={handleCancelForm}>← Back to recipes</button>
            <span className="eyebrow">YOUR KITCHEN, YOUR CREATION</span>
            <h1>{editingRecipeId ? 'Edit your recipe' : 'Share a recipe'}</h1>
            <p>Add the details so everyone can recreate your dish.</p>
          </div>
          <form className="recipe-form" onSubmit={handleAddRecipe}>
            <div className="form-section-title"><span>01</span><div><h2>Recipe basics</h2><p>Give your recipe a name and a few details.</p></div></div>
            <label>Recipe name<input type="text" name="name" placeholder="e.g. Creamy tomato pasta" value={newRecipe.name} onChange={handleInputChange} required /></label>
            <div className="form-row">
              <label>Category<select name="category" value={newRecipe.category} onChange={handleInputChange}>{categories.slice(1).map(item => <option key={item} value={item}>{item}</option>)}</select></label>
              <label>Cooking time<input type="text" name="time" placeholder="e.g. 30 min" value={newRecipe.time} onChange={handleInputChange} required /></label>
            </div>
            <div className="form-row">
              <label>Difficulty<select name="difficulty" value={newRecipe.difficulty} onChange={handleInputChange}><option>Easy</option><option>Medium</option><option>Hard</option></select></label>
              <label>Servings<input type="number" name="servings" min="1" value={newRecipe.servings} onChange={handleInputChange} required /></label>
            </div>
            <label>Upload recipe image <span className="optional-label">Optional · JPG, PNG or WebP · Max 5 MB</span>
              <input type="file" accept="image/*" onChange={handleImageChange} />
            </label>
            {imagePreview && (
              <div className="image-preview">
                <img src={imagePreview} alt="Recipe preview" />
                <span>{selectedImageFile ? selectedImageFile.name : 'Current recipe image'}</span>
              </div>
            )}

            <div className="form-section-title"><span>02</span><div><h2>Ingredients & method</h2><p>List what you need and how to prepare it.</p></div></div>
            <label>Ingredients <span className="optional-label">Separate each with a comma</span><textarea name="ingredients" placeholder="Tomatoes, olive oil, garlic, pasta..." value={newRecipe.ingredients} onChange={handleInputChange} rows="4" required /></label>
            <label>Cooking instructions<textarea name="instructions" placeholder="1. Prepare the ingredients...&#10;2. Heat the pan..." value={newRecipe.instructions} onChange={handleInputChange} rows="7" required /></label>
            <div className="form-actions">
              <button type="button" className="secondary-button" onClick={handleCancelForm}>Cancel</button>
              <button type="submit" className="primary-button" disabled={saving}>{saving ? 'Saving...' : editingRecipeId ? 'Save changes' : 'Publish recipe'}</button>
            </div>
          </form>
        </main>
      )}

      {['home', 'my-recipes', 'favourites'].includes(page) && (
        <>
          {page === 'home' && <section className="hero">
            <div className="hero-copy">
              <span className="eyebrow">FIND YOUR NEXT FAVOURITE</span>
              <h1>Every recipe has<br /><em>a story to share.</em></h1>
              <p className="subtitle">Explore simple, delicious ideas. Save the ones you love and share your own creations.</p>
              <form className="search-form" onSubmit={handleSearchSubmit}>
                <span className="search-icon">⌕</span>
                <input
                  type="search"
                  placeholder="Search dishes, ingredients..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
                {search && (
                  <button
                    type="button"
                    className="clear-search"
                    onClick={() => setSearch('')}
                  >
                    Clear
                  </button>
                )}
                <button type="submit" className="clear-search">
                  Search
                </button>
              </form>
              <p className="search-count">{filteredRecipes.length} recipes to explore</p>
            </div>
            <div className="hero-visual">
              <img src="https://images.unsplash.com/photo-1490645935967-10de6ba17061?auto=format&fit=crop&w=1000&q=85" alt="Fresh colourful meal" />
              <div className="hero-note"><strong>Cook something lovely</strong><span>Discover · Save · Share</span></div>
            </div>
          </section>}
      <section className="recipe-section" ref={resultsRef}>
        {page === 'my-recipes' && (
          <div className="section-heading">
            <h2>My Recipes</h2>
            <p>Recipes you have added.</p>
          </div>
        )}

        {page === 'favourites' && (
          <div className="section-heading">
            <h2>My Favourite Recipes</h2>
            <p>Your saved recipes.</p>
          </div>
        )}

        <div className="recipe-controls">
          <div className="categories">
            {categories.map((item) => (
              <button
                key={item}
                className={category === item ? 'active' : ''}
                onClick={() => setCategory(item)}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="filter-actions">
            {user && (
              <button
                className={showFavourites ? 'active' : ''}
                onClick={() => {
                  const openFavourites = page !== 'favourites'
                  setShowFavourites(openFavourites)
                  setShowMyRecipes(false)
                  setPage(openFavourites ? 'favourites' : 'home')
                }}
              >
                ♥ Favourites
              </button>
            )}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort recipes"
            >
              <option value="newest">Newest First</option>
              <option value="shortest">Shortest Cooking Time</option>
              <option value="longest">Longest Cooking Time</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="loading-message">
            <div className="loader"></div>
            <p>Loading recipes...</p>
          </div>
        ) : (
          <>
            <div className="recipe-grid">
              {filteredRecipes.length > 0 ? (
                filteredRecipes.slice(0, visibleCount).map((recipe) => (
                  <article className="recipe-card" key={recipe._id}>
                    <div className="recipe-card-main" role="button" tabIndex={0}
                      onClick={() => {
                        setReturnPage(page)
                        setSelectedRecipe(recipe)
                        setPage('recipe')
                      }}
                      onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setReturnPage(page)
                          setSelectedRecipe(recipe)
                          setPage('recipe')
                        }
                      }}>

                    <div className="recipe-image-container">
                      {recipe.image
                        ? <img src={getImageSrc(recipe.image)} alt={recipe.name} loading="lazy" decoding="async" />
                        : <div className="card-image-placeholder">🍽️</div>}

                      <button
                        type="button"
                        className={`favourite-button ${
                          isFavourite(recipe._id) ? 'favourited' : ''
                        }`}
                        onClick={(e) => {
                          e.stopPropagation()
                          handleToggleFavourite(recipe._id)
                        }}
                        aria-label="Toggle favourite"
                      >
                        {isFavourite(recipe._id) ? '♥' : '♡'}
                      </button>
                    </div>

                    <div className="recipe-info">
                      <span>{recipe.category}</span>
                      <h3>{recipe.name}</h3>

                      <p>⏱ {recipe.time}</p>
                      <p>Difficulty: {recipe.difficulty || 'Medium'}</p>
                      <p>Serves: {recipe.servings || 2}</p>

                      <p className="card-rating">★ {getAverageRating(recipe)}</p>
                      <button
                        type="button"
                        className={`recipe-like-button ${isLiked(recipe) ? 'liked' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          handleToggleLike(recipe)
                        }}
                        disabled={likeLoading || isOwner(recipe)}
                        aria-label={isLiked(recipe) ? 'Unlike recipe' : 'Like recipe'}
                        title={isOwner(recipe) ? 'You cannot like your own recipe' : ''}
                      >
                        {isLiked(recipe) ? '♥' : '♡'} {getLikeCount(recipe)}
                      </button>
                      <span className="view-recipe-link">View recipe →</span>

                    </div>
                    </div>
                    {isOwner(recipe) && (
                      <div className="card-owner-actions">
                        <button onClick={() => handleEditRecipe(recipe)}>Edit</button>
                        <button onClick={() => handleDeleteRecipe(recipe._id)}>Delete</button>
                      </div>
                    )}
                  </article>
                ))
              ) : (
                <p className="no-recipes">
                  {showFavourites
                    ? 'You have no favourite recipes yet.'
                    : showMyRecipes
                      ? 'You have not added any recipes yet.'
                      : 'No recipes found. Try another search or category.'}
                </p>
              )}
            </div>

            {filteredRecipes.length > visibleCount && (
              <div className="show-more-container">
                <button
                  className="show-more-button"
                  onClick={() => setVisibleCount((count) => count + 12)}
                >
                  Load More Recipes
                </button>
              </div>
            )}
          </>
        )}

      </section>
        </>
      )}

      {page === 'recipe' && selectedRecipe && (
        <main className="detail-page">
          <button className="back-link" onClick={() => {
            setPage(returnPage)
            setSelectedRecipe(null)
          }}>← Back to recipes</button>
          <div className="detail-layout">
            <div className="detail-photo">
              {selectedRecipe.image
                ? <img src={getImageSrc(selectedRecipe.image)} alt={selectedRecipe.name} />
                : <div className="detail-placeholder">🍽️</div>}
            </div>
            <article className="detail-content">
              <span className="eyebrow">{selectedRecipe.category || 'RECIPE'}</span>
              <h1>{selectedRecipe.name}</h1>
              <p className="recipe-creator">
                By {selectedRecipe.user?.name || selectedRecipe.user?.displayName || 'Community Member'}
              </p>
              <div className="detail-stats">
                <div><span>COOKING TIME</span><strong>{selectedRecipe.time || '—'}</strong></div>
                <div><span>DIFFICULTY</span><strong>{selectedRecipe.difficulty || 'Medium'}</strong></div>
                <div><span>SERVINGS</span><strong>{selectedRecipe.servings || 2}</strong></div>
              </div>
              {renderRating(selectedRecipe)}
              <div className="detail-like-area">
                <button
                  type="button"
                  className={`recipe-like-button detail-like-button ${isLiked(selectedRecipe) ? 'liked' : ''}`}
                  onClick={() => handleToggleLike(selectedRecipe)}
                  disabled={likeLoading || isOwner(selectedRecipe)}
                  aria-label={isLiked(selectedRecipe) ? 'Unlike recipe' : 'Like recipe'}
                  title={isOwner(selectedRecipe) ? 'You cannot like your own recipe' : ''}
                >
                  {isLiked(selectedRecipe) ? '♥' : '♡'} {getLikeCount(selectedRecipe)} {getLikeCount(selectedRecipe) === 1 ? 'Like' : 'Likes'}
                </button>
                {isOwner(selectedRecipe) && (
                  <span className="like-hint">You cannot like your own recipe.</span>
                )}
              </div>
              {isOwner(selectedRecipe) && (
                <div className="detail-owner-actions">
                  <button className="secondary-button" onClick={() => handleEditRecipe(selectedRecipe)}>Edit recipe</button>
                  <button className="danger-button" onClick={() => handleDeleteRecipe(selectedRecipe._id)}>Delete recipe</button>
                </div>
              )}
            </article>
          </div>
          <div className="detail-sections">
            <section><h2>Ingredients</h2><ul className="ingredient-list">{(selectedRecipe.ingredients || []).map((ingredient, index) => <li key={index}><span>✓</span>{ingredient}</li>)}</ul></section>
            <section><h2>How to make it</h2><p className="instructions-text">{selectedRecipe.instructions}</p></section>
          </div>

          <section className="comments-section">
            <div className="comments-heading">
              <h2>Comments</h2>
              <span>{comments.length} {comments.length === 1 ? 'comment' : 'comments'}</span>
            </div>

            {user ? (
              <form className="comment-form" onSubmit={handleAddComment}>
                <textarea
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Share your thoughts about this recipe..."
                  rows="3"
                  maxLength="1000"
                  required
                />
                <div className="comment-form-footer">
                  <span>{commentText.length}/1000</span>
                  <button
                    type="submit"
                    className="primary-button"
                    disabled={commentSaving || !commentText.trim()}
                  >
                    {commentSaving ? 'Posting...' : 'Post comment'}
                  </button>
                </div>
              </form>
            ) : (
              <p className="comments-login-hint">Please log in to leave a comment.</p>
            )}

            {commentsLoading ? (
              <p className="comments-status">Loading comments...</p>
            ) : comments.length > 0 ? (
              <div className="comments-list">
                {comments.map((comment) => (
                  <article className="comment-item" key={comment._id}>
                    <div className="comment-avatar">
                      {(comment.user?.name || comment.user?.email || 'U')
                        .charAt(0)
                        .toUpperCase()}
                    </div>
                    <div className="comment-content">
                      <div className="comment-meta">
                        <strong>
                          {comment.user?.name || comment.user?.email || 'User'}
                        </strong>
                        <span>
                          {comment.createdAt
                            ? new Date(comment.createdAt).toLocaleDateString()
                            : ''}
                        </span>
                      </div>
                      <p>{comment.text}</p>

                      <div className="comment-actions">
                        {user && (
                          <button
                            type="button"
                            className="comment-reply-button"
                            onClick={() => {
                              setActiveReplyCommentId(
                                activeReplyCommentId === comment._id
                                  ? null
                                  : comment._id
                              )
                            }}
                          >
                            {activeReplyCommentId === comment._id ? 'Cancel reply' : 'Reply'}
                          </button>
                        )}

                        {isCommentOwner(comment) && (
                          <button
                            type="button"
                            className="comment-delete-button"
                            onClick={() => handleDeleteComment(comment._id)}
                          >
                            Delete
                          </button>
                        )}
                      </div>

                      {activeReplyCommentId === comment._id && user && (
                        <form
                          className="reply-form"
                          onSubmit={(e) => handleAddReply(e, comment._id)}
                        >
                          <textarea
                            value={replyTexts[comment._id] || ''}
                            onChange={(e) =>
                              setReplyTexts((previous) => ({
                                ...previous,
                                [comment._id]: e.target.value
                              }))
                            }
                            placeholder="Write a reply..."
                            rows="2"
                            maxLength="1000"
                            required
                          />
                          <div className="reply-form-footer">
                            <span>{(replyTexts[comment._id] || '').length}/1000</span>
                            <button
                              type="submit"
                              className="primary-button"
                              disabled={replySaving || !(replyTexts[comment._id] || '').trim()}
                            >
                              {replySaving ? 'Posting...' : 'Post reply'}
                            </button>
                          </div>
                        </form>
                      )}

                      {comment.replies?.length > 0 && (
                        <div className="comment-replies">
                          {comment.replies.map((reply) => (
                            <div className="comment-reply" key={reply._id}>
                              <div className="reply-avatar">
                                {(reply.user?.name || reply.user?.email || 'U')
                                  .charAt(0)
                                  .toUpperCase()}
                              </div>
                              <div className="reply-content">
                                <div className="comment-meta">
                                  <strong>
                                    {reply.user?.name || reply.user?.email || 'User'}
                                  </strong>
                                  <span>
                                    {reply.createdAt
                                      ? new Date(reply.createdAt).toLocaleDateString()
                                      : ''}
                                  </span>
                                </div>
                                <p>{reply.text}</p>
                                {isReplyOwner(reply) && (
                                  <button
                                    type="button"
                                    className="comment-delete-button"
                                    onClick={() =>
                                      handleDeleteReply(comment._id, reply._id)
                                    }
                                  >
                                    Delete
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="comments-status">No comments yet. Be the first to comment.</p>
            )}
          </section>
        </main>
      )}

    </div>
  )
}

export default App