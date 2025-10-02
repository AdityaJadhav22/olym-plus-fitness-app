# Olym+ Fitness App

A comprehensive fitness application with AI-powered exercise detection using BlazePose technology.

## Features

### 🏋️ Exercise Detection
- **11 Different Exercises**: Squats, Push-ups, Bicep Curls, Lunges, Sit-ups, Tricep Extensions, Dumbbell Rows, Dumbbell Shoulder Press, Lateral Shoulder Raises, and Jumping Jacks
- **Real-time Pose Analysis**: Uses MediaPipe and BlazePose for accurate pose detection
- **Rep Counting**: Automatic repetition counting with form feedback
- **Exercise Classification**: AI-powered exercise recognition

### 🍎 Nutrition Tracking
- **Meal Planning**: Comprehensive meal planning with nutritional information
- **Calorie Tracking**: Daily calorie and macro tracking
- **Food Database**: Integration with CalorieNinjas API for food information
- **Water Intake**: Track daily water consumption

### 🛒 E-commerce Features
- **Product Catalog**: Browse fitness and nutrition products
- **Shopping Cart**: Add/remove items with quantity management
- **User Authentication**: Secure user registration and login
- **Payment Integration**: Ready for payment processing

## Tech Stack

### Frontend
- **React.js** with Material-UI components
- **MediaPipe** for real-time pose detection
- **Responsive Design** for mobile and desktop

### Backend
- **Node.js/Express** for main API server
- **Python Flask** microservice for BlazePose exercise detection
- **MongoDB** for data storage
- **JWT** for authentication

### AI/ML
- **BlazePose Classifier** for exercise recognition
- **MediaPipe Pose** for landmark detection
- **Feature Engineering** for exercise classification

## Installation

### Prerequisites
- Node.js (v14 or higher)
- Python (v3.8 or higher)
- MongoDB
- Git

### Backend Setup

1. **Install Node.js dependencies:**
   ```bash
   cd backend
   npm install
   ```

2. **Install Python dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

3. **Start MongoDB** (ensure it's running on default port 27017)

4. **Start the main backend server:**
   ```bash
   npm start
   ```

5. **Start the BlazePose microservice:**
   ```bash
   cd fitness
   python blazepose_service.py
   ```

### Frontend Setup

1. **Install dependencies:**
   ```bash
   cd frontend
   npm install
   ```

2. **Start the development server:**
   ```bash
   npm start
   ```

## Usage

1. **Register/Login** to create an account
2. **Select an exercise** from the dropdown menu
3. **Start the camera** and begin your workout
4. **Track your reps** in real-time with AI feedback
5. **Monitor your nutrition** and meal planning
6. **Shop for fitness products** in the catalog

## Exercise Detection

The app supports the following exercises with real-time rep counting:

- **Squats** (Beginner) - Knee angle detection
- **Push-ups** (Intermediate) - Elbow angle detection  
- **Bicep Curls** (Beginner) - Elbow angle detection
- **Lunges** (Intermediate) - Knee angle detection
- **Sit-ups** (Beginner) - Hip angle detection
- **Tricep Extensions** (Intermediate) - Elbow angle detection
- **Dumbbell Rows** (Intermediate) - Elbow angle detection
- **Dumbbell Shoulder Press** (Intermediate) - Elbow angle detection
- **Lateral Shoulder Raises** (Beginner) - Elbow angle detection
- **Jumping Jacks** (Beginner) - Hip angle detection

## API Endpoints

### Exercise Detection
- `POST /api/exercise/:exerciseType/process` - Process pose landmarks
- `POST /api/exercise/:exerciseType/reset` - Reset rep counter

### Nutrition
- `POST /api/nutrition/meal` - Add meal entry
- `GET /api/nutrition/tracker` - Get nutrition data

### Products
- `GET /api/products` - Get product catalog
- `POST /api/cart/add` - Add item to cart

## Configuration

### Environment Variables

**Backend (.env):**
```
PORT=5000
MONGODB_URI=mongodb://localhost:27017/olymplus
JWT_SECRET=your_jwt_secret
BLAZEPOSE_PORT=5001
```

**Frontend (.env):**
```
REACT_APP_API_URL=http://localhost:5000
```

## Project Structure

```
Olym_Project-main/
├── frontend/                 # React frontend
│   ├── src/
│   │   ├── components/
│   │   │   ├── exercise/     # Exercise detection components
│   │   │   ├── Auth/         # Authentication components
│   │   │   └── ...
│   │   └── ...
│   └── package.json
├── backend/                  # Node.js backend
│   ├── routes/              # API routes
│   ├── models/              # Database models
│   ├── fitness/             # Python microservice
│   │   └── blazepose_service.py
│   └── package.json
├── blaze-pose-classifier-main/  # BlazePose model files
└── README.md
```

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Acknowledgments

- **MediaPipe** for pose detection technology
- **BlazePose** for exercise classification
- **CalorieNinjas** for nutrition data API
- **Material-UI** for React components

## Support

For support, email support@olymplus.com or create an issue in the GitHub repository.

---

**Olym+** - Your AI-powered fitness companion 🏋️‍♂️💪
