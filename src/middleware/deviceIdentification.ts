import { Request, Response, NextFunction } from 'express';
import { User } from '../database/models/User';

/**
 * Extend Request interface to include user information
 */
declare global {
  namespace Express {
    interface Request {
      deviceInfo?: {
        deviceId: string;
        userAgent?: string;
        ip?: string;
        isNewUser: boolean;
      };
      user?: {
        id: string;
        deviceId: string;
      };
    }
  }
}

/**
 * Generate a unique device ID based on request information
 */
function generateDeviceId(req: Request): string {
  // Try to extract existing device ID from headers or query parameters
  const existingDeviceId =
    req.headers['x-device-id'] as string ||
    req.headers['device-id'] as string ||
    req.query.deviceId as string;

  if (existingDeviceId && isValidDeviceId(existingDeviceId)) {
    return existingDeviceId.trim();
  }

  // Generate a new device ID based on available information
  const userAgent = req.headers['user-agent'] || '';
  const ip = getClientIP(req);
  const acceptLanguage = req.headers['accept-language'] || '';

  // Create a hash from available information
  const dataString = `${userAgent}|${ip}|${acceptLanguage}`;
  const hash = require('crypto')
    .createHash('sha256')
    .update(dataString)
    .digest('hex')
    .substring(0, 32); // Use first 32 characters as device ID

  return hash;
}

/**
 * Get client IP address from request
 */
function getClientIP(req: Request): string {
  return (
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    (req.headers['x-real-ip'] as string) ||
    req.connection?.remoteAddress ||
    req.socket?.remoteAddress ||
    '127.0.0.1'
  );
}

/**
 * Validate device ID format
 */
function isValidDeviceId(deviceId: string): boolean {
  return typeof deviceId === 'string' &&
         deviceId.trim().length > 0 &&
         deviceId.length <= 255 &&
         /^[a-zA-Z0-9_-]+$/.test(deviceId.trim());
}

/**
 * Extract device information from request
 */
function extractDeviceInfo(req: Request): { deviceId: string; userAgent?: string; ip?: string } {
  const deviceId = generateDeviceId(req);
  const userAgent = req.headers['user-agent'] as string;
  const ip = getClientIP(req);

  return {
    deviceId,
    userAgent,
    ip
  };
}

/**
 * Device identification middleware
 * Identifies devices and ensures user exists in database
 */
export async function deviceIdentification(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const deviceInfo = extractDeviceInfo(req);

    // Store device information in request
    req.deviceInfo = {
      ...deviceInfo,
      isNewUser: false
    };

    // Find or create user based on device ID
    let user = await User.findByDeviceId(deviceInfo.deviceId);

    if (!user) {
      // Create new user if not found
      user = new User({
        deviceId: deviceInfo.deviceId
      });
      await user.save();

      req.deviceInfo.isNewUser = true;
    }

    // Add user information to request
    req.user = {
      id: user._id.toString(),
      deviceId: user.deviceId
    };

    // Add device ID to response headers for client reference
    res.setHeader('X-Device-ID', deviceInfo.deviceId);

    next();
  } catch (error) {
    console.error('Error in device identification middleware:', error);

    // Continue with request even if device identification fails
    // but add appropriate error information
    res.status(500).json({
      success: false,
      error: {
        code: 'DEVICE_IDENTIFICATION_ERROR',
        message: 'Failed to identify device'
      }
    });
  }
}

/**
 * Optional device identification middleware
 * Similar to deviceIdentification but doesn't fail the request
 * Useful for endpoints where device identification is optional
 */
export async function optionalDeviceIdentification(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const deviceInfo = extractDeviceInfo(req);

    // Store device information in request
    req.deviceInfo = {
      ...deviceInfo,
      isNewUser: false
    };

    // Try to find user but don't create one if not found
    const user = await User.findByDeviceId(deviceInfo.deviceId);

    if (user) {
      // Add user information to request if found
      req.user = {
        id: user._id.toString(),
        deviceId: user.deviceId
      };
    }

    // Add device ID to response headers for client reference
    res.setHeader('X-Device-ID', deviceInfo.deviceId);

    next();
  } catch (error) {
    console.error('Error in optional device identification middleware:', error);

    // Continue with request even if device identification fails
    next();
  }
}

/**
 * Validate device ID middleware
 * Validates that a device ID is provided in the request
 */
export function validateDeviceId(req: Request, res: Response, next: NextFunction): void {
  const deviceId =
    req.headers['x-device-id'] as string ||
    req.headers['device-id'] as string ||
    req.query.deviceId as string ||
    req.body.deviceId;

  if (!deviceId) {
    res.status(400).json({
      success: false,
      error: {
        code: 'DEVICE_ID_REQUIRED',
        message: 'Device ID is required. Provide it in x-device-id header, deviceId query parameter, or request body.'
      }
    });
    return;
  }

  if (!isValidDeviceId(deviceId)) {
    res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_DEVICE_ID',
        message: 'Device ID must be a valid string containing only letters, numbers, hyphens, and underscores.'
      }
    });
    return;
  }

  // Add validated device ID to request
  req.deviceInfo = {
    deviceId: deviceId.trim(),
    isNewUser: false
  };

  next();
}

export default {
  deviceIdentification,
  optionalDeviceIdentification,
  validateDeviceId
};