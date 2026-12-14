import { Response } from "express";
import jwt, { SignOptions } from "jsonwebtoken";
import { authConfig } from "../config/security";

/**
 * `tv` is the user's tokenVersion when the token was issued. Bumping the column revokes every
 * token issued before (sign out everywhere, suspension). Tokens issued before this claim existed
 * count as version 0.
 */
export const signAuthToken = (userId: string, tokenVersion: number): string => {
  const options: SignOptions = {
    algorithm: "HS256",
    expiresIn: authConfig.jwtExpiresIn as SignOptions["expiresIn"],
  };

  return jwt.sign({ userId, tv: tokenVersion }, authConfig.jwtSecret, options);
};

export const setAuthCookie = (res: Response, token: string): void => {
  res.cookie("token", token, {
    ...authConfig.cookieOptions,
    maxAge: authConfig.cookieMaxAgeMs,
  });
};

export const clearAuthCookie = (res: Response): void => {
  res.clearCookie("token", authConfig.cookieOptions);
};
