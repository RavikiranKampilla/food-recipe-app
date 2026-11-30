# RecipeBook – Food Recipe Application

RecipeBook is a full-stack web application that allows users to explore, create, manage, and save their favourite recipes. It provides a simple interface for discovering recipes and managing personal cooking ideas.

## Features

- User registration and login using Firebase Authentication
- Google Sign-In
- Explore and search recipes
- Filter recipes by category
- View detailed recipe information
- Add, edit, and delete your own recipes
- Add recipes to favourites
- Rate recipes
- View your own recipes
- Forgot password through email reset
- User profile management

## Screenshots

### 1. Home Page


![Home Page 1](./screenshots/Home1.png)

![Home Page 2](./screenshots/Home2.png)


### 2. Login Page

![Login Page](./screenshots/Login.png)

### 3. Signup Page

![Signup Page](screenshots/signup.png)

### 4. Google Login

![Google Login](screenshots/google-login.png)

### 5. Recipe Details

![Recipe Details](screenshots/recipe-details.png)

### 6. Add Recipe

![Add Recipe](screenshots/add-recipe.png)

### 7. My Recipes

![My Recipes](screenshots/my-recipes.png)

### 8. Favourites

![Favourites](screenshots/favourites.png)

## Technologies Used

**Frontend**
- React.js
- Vite
- JavaScript
- HTML
- CSS
- Axios

**Backend**
- Node.js
- Express.js
- Firebase Admin SDK

**Database and Authentication**
- MongoDB Atlas
- Mongoose
- Firebase Authentication

**Deployment**
- Render
- GitHub

## Project Structure

```text
food-recipe-app/
│
├── backend/
│   ├── config/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── server.js
│   └── package.json
│
├── frontend/
│   ├── public/
│   ├── src/
│   └── package.json
│
├── screenshots/
│   ├── add-recipe.png
│   ├── favourites.png
│   ├── google-login.png
│   ├── home1.png
│   ├── home2.png
│   ├── login.png
│   ├── my-recipes.png
│   ├── recipe-details.png
│   └── signup.png
│
└── README.md
```

## Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/RavikiranKampilla/food-recipe-app.git
cd food-recipe-app
```

### 2. Backend Setup

```bash
cd backend
npm install
```

Create a `.env` file inside the backend folder:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
FIREBASE_SERVICE_ACCOUNT=your_firebase_service_account_json
```

Start the backend:

```bash
npm run dev
```

### 3. Frontend Setup

Open another terminal:

```bash
cd frontend
npm install
```

Create a `.env` file inside the frontend folder:

```env
VITE_API_URL=http://localhost:5000
VITE_FIREBASE_API_KEY=your_firebase_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_firebase_auth_domain
VITE_FIREBASE_PROJECT_ID=your_firebase_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_firebase_storage_bucket
VITE_FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
VITE_FIREBASE_APP_ID=your_firebase_app_id
```

Start the frontend:

```bash
npm run dev
```

Open the local URL displayed in the terminal.

## Authentication

RecipeBook uses Firebase Authentication for user registration and login.

- Email and password authentication
- Google Sign-In
- Password reset through email
- Firebase Admin SDK verifies authentication tokens on the backend

## Database

MongoDB Atlas is used to store application data.

**Users Collection**
- User information
- Email
- Firebase UID

**Recipes Collection**
- Recipe name
- Ingredients
- Instructions
- Category
- Ratings
- Recipe owner information

Passwords are managed by Firebase Authentication and are not stored directly in MongoDB.

## Live Demo

- **Frontend:** https://food-recipe-app-1-cbfl.onrender.com
- **Backend:** https://food-recipe-app-jjuq.onrender.com
- **GitHub:** https://github.com/RavikiranKampilla/food-recipe-app

## Future Improvements

- Recipe image upload
- More recipe categories
- Advanced search and filtering
- Improved user profile management

## Author

**Kampilla Ravikiran**

GitHub: https://github.com/RavikiranKampilla