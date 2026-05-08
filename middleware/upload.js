// middleware/upload.js
// Multer file upload configuration

const multer = require("multer");
const path = require("path");
const fs = require("fs");

console.log("[Upload] Loading file upload middleware...");

const MAX_FILE_SIZE =
  (parseInt(process.env.MAX_FILE_SIZE_MB) || 5) * 1024 * 1024;

// Ensure upload directories exist
const uploadDirs = [
  "./public/uploads",
  "./public/uploads/profiles",
  "./public/uploads/vendors",
  "./public/uploads/menu-items",
  "./public/uploads/documents",
];

uploadDirs.forEach((dir) => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
    console.log(`[Upload] Created directory: ${dir}`);
  }
});

// Storage configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    let uploadPath = "./public/uploads";

    if (file.fieldname === "profile_picture") {
      uploadPath = "./public/uploads/profiles";
    } else if (file.fieldname === "logo") {
      uploadPath = "./public/uploads/vendors";
    } else if (file.fieldname === "menu_image") {
      uploadPath = "./public/uploads/menu-items";
    } else if (file.fieldname === "id_document") {
      uploadPath = "./public/uploads/documents";
    }

    console.log(`[Upload] Destination set to: ${uploadPath}`);
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname).toLowerCase();
    const filename = `${file.fieldname}-${uniqueSuffix}${ext}`;
    console.log(`[Upload] Generated filename: ${filename}`);
    cb(null, filename);
  },
});

// File filter - only allow images
const imageFileFilter = (req, file, cb) => {
  const allowedTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
  if (allowedTypes.includes(file.mimetype)) {
    console.log(`[Upload] ✅ File type accepted: ${file.mimetype}`);
    cb(null, true);
  } else {
    console.log(`[Upload] ❌ File type rejected: ${file.mimetype}`);
    cb(new Error("Only JPEG, PNG, and WebP images are allowed"), false);
  }
};

// Document filter (for vendor ID)
const documentFileFilter = (req, file, cb) => {
  const allowedTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "application/pdf",
  ];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Only JPEG, PNG, or PDF files are allowed"), false);
  }
};

// Profile picture upload
const uploadProfilePicture = multer({
  storage,
  fileFilter: imageFileFilter,
  limits: { fileSize: MAX_FILE_SIZE },
}).single("profile_picture");

// Vendor logo upload
const uploadVendorLogo = multer({
  storage,
  fileFilter: imageFileFilter,
  limits: { fileSize: MAX_FILE_SIZE },
}).single("logo");

// Menu item image upload
const uploadMenuImage = multer({
  storage,
  fileFilter: imageFileFilter,
  limits: { fileSize: MAX_FILE_SIZE },
}).single("menu_image");

// Vendor application uploads (logo + ID document)
const uploadVendorDocuments = multer({
  storage,
  fileFilter: documentFileFilter,
  limits: { fileSize: MAX_FILE_SIZE },
}).fields([
  { name: "logo", maxCount: 1 },
  { name: "id_document", maxCount: 1 },
]);

// Error handler for multer
const handleUploadError = (err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      console.log("[Upload] ❌ File too large");
      return res.status(400).json({
        success: false,
        message: `File too large. Maximum size is ${process.env.MAX_FILE_SIZE_MB || 5}MB`,
      });
    }
    console.log("[Upload] ❌ Multer error:", err.message);
    return res.status(400).json({
      success: false,
      message: err.message,
    });
  }
  if (err) {
    console.log("[Upload] ❌ Upload error:", err.message);
    return res.status(400).json({
      success: false,
      message: err.message,
    });
  }
  next();
};

// Helper: Delete old file when replacing
const deleteFile = (filePath) => {
  if (!filePath) return;
  const fullPath = path.join("./public", filePath);
  if (fs.existsSync(fullPath)) {
    fs.unlinkSync(fullPath);
    console.log(`[Upload] Deleted old file: ${fullPath}`);
  }
};

console.log("[Upload] ✅ Upload middleware configured");
console.log(`[Upload] Max file size: ${MAX_FILE_SIZE / 1024 / 1024}MB`);

module.exports = {
  uploadProfilePicture,
  uploadVendorLogo,
  uploadMenuImage,
  uploadVendorDocuments,
  handleUploadError,
  deleteFile,
};
