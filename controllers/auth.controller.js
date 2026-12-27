import * as __cjsModule0 from '../utils/authCookie.js';
import * as __cjsModule1 from '../services/reverseGeocoding.service.js';
import User from '../models/User.models.js';
import Supplier from '../models/Supplier.models.js';
import Shop from '../models/Shop.models.js';
import asyncHandler from '../utils/asyncHandler.js';
import controllerError from '../utils/controllerError.js';
import * as authDbc from '../dbc/auth.dbc.js';
import { deleteCachedKeys, getCachedJson, setCachedJson } from '../services/cache.service.js';
import { userProfileKey } from '../cache/cacheKeys.js';

const { setAuthCookie, clearAuthCookie } = __cjsModule0;



const { forwardGeocode, reverseGeocode, ReverseGeocodingError } = __cjsModule1;

// @desc    Public customer registration
// @route   POST /api/auth/register
export const register = async (req, res) => {
  try {
    const { name, phone, password, latitude, longitude } = req.body;
    const hasLatitude = latitude !== undefined;
    const hasLongitude = longitude !== undefined;
    if (hasLatitude !== hasLongitude) {
      return res.status(400).json({
        success: false,
        message: 'Latitude and longitude must be provided together'
      });
    }
    const location = hasLatitude ? {
      type: 'Point',
      coordinates: [Number(longitude), Number(latitude)]
    } : undefined;

    // Check existing user
    const existingUser = await User.findOne({ phone });
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'Phone number already registered' });
    }

    const user = await User.create({
      name,
      phone,
      password,
      ...(location ? { location } : {})
    });

    setAuthCookie(res, user);

    await setCachedJson(userProfileKey(user._id.toString()), {
      _id: user._id,
      name: user.name,
      phone: user.phone,
      role: user.role,
      permissions: user.permissions || [],
      shop: user.shop || null,
      supplierProfile: user.supplierProfile || null,
      location: user.location || undefined,
      address: user.address || undefined,
      isActive: user.isActive
    }, 900);

    res.status(201).json({
      success: true,
      message: 'Customer registration successful',
      data: {
        user: {
          id: user._id,
          name: user.name,
          phone: user.phone,
          role: user.role,
          permissions: user.permissions || [],
          location: user.location || undefined,
          address: user.address || undefined,
          shop: null
        }
      }
    });
  } catch (error) {
    return controllerError(res, error);
  }
};

// @desc    Admin creates managed account (shopowner/supplier)
// @route   POST /api/auth/create-account
export const createManagedAccount = async (req, res) => {
  try {
    const { name, phone, accountType, password, permissions, shopName } = req.body;

    const existingUser = await User.findOne({ phone });
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'Phone number already registered' });
    }

    if (!password || password.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Password of at least 6 characters is required'
      });
    }

    let userData;
    if (accountType === 'shopowner') {
      if (req.user.role !== 'admin') {
        return res.status(403).json({ success: false, message: 'Only admins can create business owner accounts' });
      }

      // Create user first, then shop
      const managedUser = await User.create({
        name,
        phone,
        password,
        role: 'shopOwner'
      });

      const shopData = {
        name: shopName || `${name}'s Shop`,
        owner: managedUser._id
      };
      if (req.body.businessCategory) {
        shopData.businessCategory = req.body.businessCategory;
      }

      const newShop = await Shop.create(shopData);

      await User.findByIdAndUpdate(managedUser._id, { shop: newShop._id });

      return res.status(201).json({
        success: true,
        message: 'Shop owner account created',
        data: {
          user: {
            id: managedUser._id,
            name: managedUser.name,
            phone: managedUser.phone,
            role: managedUser.role,
            shop: newShop._id
          }
        }
      });
    } else {
      if (!req.user.shop) {
        return res.status(403).json({ success: false, message: 'A shop owner account is required to create shop team access' });
      }

      let supplierProfile = null;
      if (accountType === 'supplier') {
        supplierProfile = await Supplier.findOne({ shop: req.user.shop, phone }).select('_id');
        if (!supplierProfile) {
          supplierProfile = await Supplier.create({
            shop: req.user.shop,
            name,
            phone
          });
        }
      }

      userData = {
        name,
        phone,
        password,
        role: 'staff',
        permissions: Array.isArray(permissions) && permissions.length > 0
          ? permissions
          : accountType === 'supplier'
            ? ['inventory', 'products']
            : ['billing', 'inventory', 'customers', 'products'],
        shop: req.user.shop,
        ...(supplierProfile ? { supplierProfile: supplierProfile._id } : {})
      };
    }

    const managedUser = await User.create(userData);

    res.status(201).json({
      success: true,
      message: `${accountType === 'supplier' ? 'Supplier' : accountType === 'staff' ? 'Shop staff' : 'Shop owner'} account created`,
      data: {
        user: {
          id: managedUser._id,
          name: managedUser.name,
          phone: managedUser.phone,
          role: managedUser.role,
          permissions: managedUser.permissions,
          shop: managedUser.shop
        }
      }
    });
  } catch (error) {
    return controllerError(res, error);
  }
};

// @desc    List staff and supplier accounts for the current shop
// @route   GET /api/auth/shop-team
export const listShopTeam = asyncHandler(async (req, res) => {
  if (!req.user.shop) {
    return res.status(403).json({ success: false, message: 'A shop owner account is required' });
  }

  const users = await User.find({
    shop: req.user.shop,
    role: 'staff'
  })
    .select('name phone role permissions supplierProfile isActive lastLogin createdAt')
    .populate('supplierProfile', 'name phone')
    .sort({ createdAt: -1 })
    .lean();

  return res.json({ success: true, data: users });
});

// @desc    Login with phone + password
// @route   POST /api/auth/login
export const login = async (req, res) => {
  try {
    const { phone, password } = req.body;

    const user = await User.findOne({ phone })
      .select('+password +tokenVersion')
      .populate('shop', 'name logo');
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid phone number or password' });
    }

    if (!user.isActive) {
      return res.status(401).json({ success: false, message: 'Account is disabled' });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid phone number or password' });
    }

    // Update last login
    user.lastLogin = new Date();
    await user.save();

    setAuthCookie(res, user);

    await setCachedJson(userProfileKey(user._id.toString()), {
      _id: user._id,
      name: user.name,
      phone: user.phone,
      role: user.role,
      permissions: user.permissions || [],
      shop: user.shop || null,
      supplierProfile: user.supplierProfile || null,
      location: user.location || undefined,
      address: user.address || undefined,
      isActive: user.isActive,
      lastLogin: user.lastLogin
    }, 900);

    res.json({
      success: true,
      message: 'Login successful',
      data: {
        user: {
          id: user._id,
          name: user.name,
          phone: user.phone,
          role: user.role,
          permissions: user.permissions || [],
          supplierProfile: user.supplierProfile || null,
          location: user.location || undefined,
          address: user.address || undefined,
          shop: user.shop
        }
      }
    });
  } catch (error) {
    return controllerError(res, error);
  }
};

// @desc    Send OTP
// @route   POST /api/auth/send-otp
export const sendOTP = async (req, res) => {
  try {
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        message: 'OTP delivery is not configured'
      });
    }

    const { phone } = req.body;
    const user = await User.findOne({ phone });
    if (!user || !user.isActive) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const otp = user.generateOTP();
    await user.save();

    res.json({
      success: true,
      message: 'OTP sent successfully',
      data: { otp }
    });
  } catch (error) {
    return controllerError(res, error);
  }
};

// @desc    Verify OTP & Login
// @route   POST /api/auth/verify-otp
export const verifyOTP = async (req, res) => {
  try {
    const { phone, otp } = req.body;
    const user = await User.findOne({ phone })
      .select('+tokenVersion')
      .populate('shop', 'name logo');

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (!user.isActive) {
      return res.status(401).json({ success: false, message: 'Account is disabled' });
    }

    if (!user.otp || !user.otp.code || user.otp.expiresAt < new Date()) {
      return res.status(400).json({ success: false, message: 'OTP expired or invalid' });
    }

    if (!user.verifyOTP(otp)) {
      user.otp.attempts = (user.otp.attempts || 0) + 1;
      if (user.otp.attempts >= 5) user.otp = undefined;
      await user.save();
      return res.status(400).json({ success: false, message: 'Invalid OTP' });
    }

    // Clear OTP
    user.otp = undefined;
    user.lastLogin = new Date();
    await user.save();

    setAuthCookie(res, user);

    await setCachedJson(userProfileKey(user._id.toString()), {
      _id: user._id,
      name: user.name,
      phone: user.phone,
      role: user.role,
      permissions: user.permissions || [],
      shop: user.shop || null,
      supplierProfile: user.supplierProfile || null,
      location: user.location || undefined,
      address: user.address || undefined,
      isActive: user.isActive,
      lastLogin: user.lastLogin
    }, 900);

    res.json({
      success: true,
      message: 'OTP verified, login successful',
      data: {
        user: {
          id: user._id,
          name: user.name,
          phone: user.phone,
          role: user.role,
          permissions: user.permissions || [],
          supplierProfile: user.supplierProfile || null,
          location: user.location || undefined,
          address: user.address || undefined,
          shop: user.shop
        }
      }
    });
  } catch (error) {
    return controllerError(res, error);
  }
};

// @desc    Reset password with phone + OTP
// @route   POST /api/auth/forgot-password
export const forgotPassword = async (req, res) => {
  try {
    const { phone, otp, newPassword } = req.body;

    const user = await User.findOne({ phone }).select('+password +tokenVersion');
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (!user.isActive) {
      return res.status(401).json({ success: false, message: 'Account is disabled' });
    }

    if (!user.otp || !user.otp.code || user.otp.expiresAt < new Date()) {
      return res.status(400).json({ success: false, message: 'OTP expired or invalid' });
    }

    if (!user.verifyOTP(otp)) {
      user.otp.attempts = (user.otp.attempts || 0) + 1;
      if (user.otp.attempts >= 5) user.otp = undefined;
      await user.save();
      return res.status(400).json({ success: false, message: 'Invalid OTP' });
    }

    user.password = newPassword;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    user.otp = undefined;
    await user.save();
    clearAuthCookie(res);

    res.json({
      success: true,
      message: 'Password reset successful. Please login with new password.'
    });
  } catch (error) {
    return controllerError(res, error);
  }
};

// @desc    Get current user profile
// @route   GET /api/auth/me
export const getMe = async (req, res) => {
  try {
    const profileKey = userProfileKey(req.user._id.toString());
    const cachedProfile = await getCachedJson(profileKey);
    if (cachedProfile) {
      return res.json({ success: true, data: cachedProfile, cached: true });
    }

    let user = await User.findById(req.user._id)
      .select('name phone role permissions shop supplierProfile location address isActive lastLogin createdAt')
      .populate('shop');

    const profile = user?.toObject ? user.toObject() : user;
    await setCachedJson(profileKey, profile, 900);

    res.json({
      success: true,
      data: profile,
      cached: false
    });
  } catch (error) {
    return controllerError(res, error);
  }
};

// @desc    Save customer location for nearby shop discovery
// @route   POST /api/auth/location
export const updateLocation = async (req, res) => {
  try {
    const { latitude, longitude } = req.body;
    const location = { type: 'Point', coordinates: [Number(longitude), Number(latitude)] };
    let address;
    let addressLookupFailed = false;

    try {
      address = await reverseGeocode(Number(latitude), Number(longitude));
    } catch (error) {
      if (!(error instanceof ReverseGeocodingError)) throw error;
      addressLookupFailed = true;
    }

    const update = { $set: { location } };
    if (address) {
      update.$set.address = address;
    } else if (addressLookupFailed) {
      update.$unset = { address: 1 };
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      update,
      { new: true, runValidators: true }
    ).select('name phone role location address');

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    await deleteCachedKeys(userProfileKey(req.user._id.toString()));
    return res.json({
      success: true,
      data: user,
      addressLookupFailed,
      message: 'Location saved successfully'
    });
  } catch (error) {
    return controllerError(res, error);
  }
};

// @desc    Save customer location from a manually entered address
// @route   POST /api/auth/location/address
export const updateLocationFromAddress = async (req, res) => {
  try {
    const address = {
      street: req.body.street?.trim() || '',
      city: req.body.city.trim(),
      state: req.body.state?.trim() || '',
      pincode: req.body.pincode?.trim() || ''
    };
    const formatQuery = parts => [...parts, 'India'].filter(Boolean).join(', ');
    const queries = [
      formatQuery([address.street, address.city, address.state, address.pincode]),
      formatQuery([address.street, address.city, address.state]),
      formatQuery([address.city, address.state, address.pincode]),
      formatQuery([address.city, address.state]),
      address.pincode ? formatQuery([address.pincode]) : ''
    ];
    let geocodedLocation;

    try {
      geocodedLocation = await forwardGeocode(queries);
    } catch (error) {
      if (!(error instanceof ReverseGeocodingError)) throw error;
      return res.status(503).json({
        success: false,
        code: 'LOCATION_LOOKUP_UNAVAILABLE',
        message: 'Address lookup is unavailable. Please try again later.'
      });
    }

    if (!geocodedLocation) {
      return res.status(422).json({
        success: false,
        code: 'LOCATION_ADDRESS_NOT_FOUND',
        message: 'We could not find this address. Check the details and try again.'
      });
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      {
        $set: {
          location: { type: 'Point', coordinates: geocodedLocation.coordinates },
          address
        }
      },
      { new: true, runValidators: true }
    ).select('name phone role location address');

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    await deleteCachedKeys(userProfileKey(req.user._id.toString()));
    return res.json({
      success: true,
      data: user,
      approximateLocation: geocodedLocation.approximate,
      message: 'Location saved successfully'
    });
  } catch (error) {
    return controllerError(res, error);
  }
};

// @desc    Change password
// @route   PUT /api/auth/change-password
export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id).select('+password +tokenVersion');

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (!(await user.matchPassword(currentPassword))) {
      return res.status(400).json({ success: false, message: 'Current password is incorrect' });
    }

    user.password = newPassword;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    setAuthCookie(res, user);
    res.json({ success: true, message: 'Password changed successfully' });
  } catch (error) {
    return controllerError(res, error);
  }
};

export const logout = asyncHandler(async (req, res) => {
  await authDbc.blacklistToken(req.authToken, req.authPayload.exp);
  clearAuthCookie(res);
  return res.json({ success: true, message: 'Logged out' });
});

export const deleteAccount = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).select('+tokenVersion');
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  user.isActive = false;
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  user.refreshToken = undefined;
  user.otp = undefined;
  await user.save();

  await deleteCachedKeys(userProfileKey(req.user._id.toString()));
  clearAuthCookie(res);
  return res.json({ success: true, message: 'Account deactivated successfully' });
});
