import jwt from "jsonwebtoken";

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || typeof secret !== "string" || secret.trim().length === 0) {
    throw new Error("JWT_SECRET environment variable is not configured.");
  }
  return secret;
}

export function signAuthToken(userId, tokenVersion = 0) {
  const secret = getJwtSecret();
  return jwt.sign(
    { id: String(userId), tv: Number.isInteger(tokenVersion) ? tokenVersion : 0 },
    secret,
    { algorithm: "HS256", expiresIn: "30d" }
  );
}

export function verifyAuthToken(token) {
  if (!token || typeof token !== "string") {
    throw new Error("Missing token");
  }
  const secret = getJwtSecret();
  return jwt.verify(token, secret, { algorithms: ["HS256"] });
}
