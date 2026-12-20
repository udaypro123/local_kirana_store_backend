import * as __cjsModule0 from '../services/reverseGeocoding.service.js';
import Shop from '../models/Shop.models.js';

const { reverseGeocode, ReverseGeocodingError } = __cjsModule0;

// @desc    Get shop profile
// @route   GET /api/shop
export const getShop = async (req, res) => {
  try {
    const shop = await Shop.findById(req.user.shop).populate('businessCategory');
    if (!shop) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }
    res.json({ success: true, data: shop });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update shop profile
// @route   PUT /api/shop
export const updateShop = async (req, res) => {
  try {
    const allowedFields = [
      'name', 'address', 'phone', 'gstNumber', 'panNumber',
      'upiId', 'bankDetails', 'timing', 'deliveryRadius', 'settings',
      'businessCategory'
    ];

    const updates = {};
    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    });

    const shop = await Shop.findByIdAndUpdate(
      req.user.shop,
      { $set: updates },
      { new: true, runValidators: true }
    );

    res.json({ success: true, message: 'Shop updated', data: shop });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Save shop location for nearby shop discovery
// @route   POST /api/shop/location
export const updateShopLocation = async (req, res) => {
  try {
    const { latitude, longitude } = req.body;
    let address;
    let addressLookupFailed = false;
    try {
      address = await reverseGeocode(Number(latitude), Number(longitude));
    } catch (error) {
      if (!(error instanceof ReverseGeocodingError)) throw error;
      addressLookupFailed = true;
    }

    const updates = {
      location: {
        type: 'Point',
        coordinates: [Number(longitude), Number(latitude)]
      }
    };

    if (address) {
      Object.entries(address).forEach(([field, value]) => {
        if (value) updates[`address.${field}`] = value;
      });
    }

    const shop = await Shop.findOneAndUpdate(
      { _id: req.user.shop, owner: req.user._id },
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!shop) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }

    return res.json({
      success: true,
      data: shop,
      addressLookupFailed,
      message: 'Shop location saved successfully'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update shop settings
// @route   PUT /api/shop/settings
export const updateSettings = async (req, res) => {
  try {
    const shop = await Shop.findById(req.user.shop);
    if (!shop) {
      return res.status(404).json({ success: false, message: 'Shop not found' });
    }

    Object.keys(req.body).forEach(key => {
      if (shop.settings[key] !== undefined) {
        shop.settings[key] = req.body[key];
      }
    });

    await shop.save();
    res.json({ success: true, message: 'Settings updated', data: shop.settings });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
