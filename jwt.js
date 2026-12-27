const { SignJWT, jwtVerify } = require("jose");

class JsonWebTokenError extends Error {
  constructor(message) {
    super(message);
    this.name = "JsonWebTokenError";
  }
}

class TokenExpiredError extends JsonWebTokenError {
  constructor(message) {
    super(message);
    this.name = "TokenExpiredError";
  }
}

const toKey = (secret) => new TextEncoder().encode(secret);

const sign = (payload, secret, { expiresIn, issuer } = {}) => {
  const token = new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt();
  if (issuer) token.setIssuer(issuer);
  if (expiresIn) {
    token.setExpirationTime(
      typeof expiresIn === "number" ? `${expiresIn}s` : expiresIn,
    );
  }
  return token.sign(toKey(secret));
};

const verify = async (token, secret) => {
  try {
    const { payload } = await jwtVerify(token, toKey(secret), {
      algorithms: ["HS256"],
    });
    return payload;
  } catch (err) {
    if (err.code === "ERR_JWT_EXPIRED")
      throw new TokenExpiredError("jwt expired");
    throw new JsonWebTokenError(err.message);
  }
};

module.exports = { sign, verify, JsonWebTokenError, TokenExpiredError };
