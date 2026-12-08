const cloudinary = require('cloudinary').v2;
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const config = require('./env');

const isCloudinaryConfigured = Boolean(
  config.cloudinary.cloudName &&
    config.cloudinary.apiKey &&
    config.cloudinary.apiSecret
);

if (isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: config.cloudinary.cloudName,
    api_key: config.cloudinary.apiKey,
    api_secret: config.cloudinary.apiSecret,
    secure: true,
  });
}

const PRIVATE_UPLOAD_DIR = path.resolve(__dirname, '../uploads/private');

async function uploadVerificationDocument(file, partnerId) {
  if (isCloudinaryConfigured) {
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `swiftfleet/verification/${partnerId}`,
          resource_type: 'auto',
          type: 'authenticated',
        },
        (error, result) => {
          if (error) return reject(error);
          resolve({
            url: result.secure_url,
            publicId: result.public_id,
            storage: 'cloudinary',
            originalName: file.originalname,
            mimeType: file.mimetype,
            sizeBytes: file.size,
          });
        }
      );
      stream.end(file.buffer);
    });
  }

  if (!fs.existsSync(PRIVATE_UPLOAD_DIR)) {
    fs.mkdirSync(PRIVATE_UPLOAD_DIR, { recursive: true });
  }

  const ext = path.extname(file.originalname).toLowerCase() || '.bin';
  const safeFileName = `${partnerId}-${crypto.randomBytes(12).toString('hex')}${ext}`;
  const fullPath = path.join(PRIVATE_UPLOAD_DIR, safeFileName);

  await fs.promises.writeFile(fullPath, file.buffer);

  return {
    url: `/api/partners/documents/${safeFileName}`,
    publicId: safeFileName,
    storage: 'local_private',
    originalName: file.originalname,
    mimeType: file.mimetype,
    sizeBytes: file.size,
  };
}

module.exports = {
  cloudinary,
  isCloudinaryConfigured,
  uploadVerificationDocument,
  PRIVATE_UPLOAD_DIR,
};
