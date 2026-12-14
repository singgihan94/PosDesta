const fs = require('fs');
const path = require('path');
const multer = require('multer');
const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
require('dotenv').config();

const hasCloudinary = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_SECRET
);

function createLocalStorage(subFolder) {
  const targetDir = path.join(__dirname, '..', 'uploads', subFolder);
  return multer.diskStorage({
    destination: (req, file, cb) => {
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }
      cb(null, targetDir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '') || '.jpg';
      const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
      cb(null, unique);
    }
  });
}

let productStorage, logoStorage, backgroundStorage;

if (hasCloudinary) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
  });

  productStorage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: {
      folder: 'skyra-coffee/products',
      allowed_formats: ['jpg', 'png', 'jpeg', 'webp'],
      transformation: [{ width: 500, height: 500, crop: 'limit' }]
    }
  });

  logoStorage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: {
      folder: 'skyra-coffee/store',
      allowed_formats: ['jpg', 'png', 'jpeg', 'webp', 'svg'],
      transformation: [{ width: 200, height: 200, crop: 'limit' }]
    }
  });

  backgroundStorage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: {
      folder: 'skyra-coffee/store',
      allowed_formats: ['jpg', 'png', 'jpeg', 'webp'],
      transformation: [{ width: 1920, height: 1080, crop: 'limit' }]
    }
  });
} else {
  productStorage = createLocalStorage('products');
  logoStorage = createLocalStorage('logo');
  backgroundStorage = createLocalStorage('background');
}

function getUploadedFileUrl(file, subFolder) {
  if (!file) return null;
  if (file.path && /^https?:\/\//i.test(file.path)) {
    return file.path;
  }
  return `/uploads/${subFolder}/${file.filename}`;
}

module.exports = {
  cloudinary,
  productStorage,
  logoStorage,
  backgroundStorage,
  getUploadedFileUrl
};
