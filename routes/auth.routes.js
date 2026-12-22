import express from 'express';
import { protect, authorize } from '../middleware/auth.middleware.js';
import {
  register,
  login,
  sendOTP,
  verifyOTP,
  forgotPassword,
  getMe,
  listShopTeam,
  updateLocation,
  updateLocationFromAddress,
  changePassword,
  createManagedAccount,
  logout,
  deleteAccount
} from '../controllers/auth.controller.js';
import {
  registerValidation,
  loginValidation,
  sendOtpValidation,
  verifyOtpValidation,
  forgotPasswordValidation,
  updateLocationValidation,
  updateLocationFromAddressValidation,
  createAccountValidation,
  changePasswordValidation
} from '../validators/auth.validator.js';

const router = express.Router();

// Register
router.post('/register', registerValidation, register);

// Login
router.post('/login', loginValidation, login);

// OTP
router.post('/send-otp', sendOtpValidation, sendOTP);

router.post('/verify-otp', verifyOtpValidation, verifyOTP);

// Forgot password
router.post('/forgot-password', forgotPasswordValidation, forgotPassword);

// Protected routes
router.get('/me', protect, getMe);
router.post('/location', protect, authorize('customer'), updateLocationValidation, updateLocation);
router.post('/location/address', protect, authorize('customer'), updateLocationFromAddressValidation, updateLocationFromAddress);
router.post('/create-account', protect, authorize('admin', 'shopOwner'), createAccountValidation, createManagedAccount);
router.get('/shop-team', protect, authorize('shopOwner'), listShopTeam);
router.put('/change-password', protect, changePasswordValidation, changePassword);
router.delete('/account', protect, deleteAccount);
router.post('/logout', protect, logout);

export default router;
