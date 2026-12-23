const jwt = require("jsonwebtoken");
const crypto = require("crypto");
require("dotenv").config();

const REFRESH_TOKEN_DAYS = 14;
const REFRESH_COOKIE = "refreshToken";

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/users",
};

const signAccessToken = ({ id, email }) =>
  jwt.sign({ id, email }, process.env.PRIVATE_KEY, {
    expiresIn: "15m",
    issuer: "eunmi",
  });

const createRefreshToken = () => crypto.randomBytes(32).toString("hex");

// DB에는 원문 대신 해시만 저장한다
const hashRefreshToken = (token) =>
  crypto.createHash("sha256").update(token).digest("hex");

const setRefreshCookie = (res, token) =>
  res.cookie(REFRESH_COOKIE, token, {
    ...cookieOptions,
    maxAge: REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000,
  });

const clearRefreshCookie = (res) =>
  res.clearCookie(REFRESH_COOKIE, cookieOptions);

const getRefreshToken = (req) => {
  const token = req.cookies[REFRESH_COOKIE];
  return typeof token === "string" ? token : null;
};

module.exports = {
  REFRESH_TOKEN_DAYS,
  signAccessToken,
  createRefreshToken,
  hashRefreshToken,
  setRefreshCookie,
  clearRefreshCookie,
  getRefreshToken,
};
