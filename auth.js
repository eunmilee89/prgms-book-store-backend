const jwt = require("./jwt");
require("dotenv").config();

const ensureAuthorization = async (req) => {
  try {
    const token = req.headers["authorization"];
    if (!token) return new jwt.JsonWebTokenError("no token");
    return await jwt.verify(token, process.env.PRIVATE_KEY);
  } catch (err) {
    return err; // TokenExpiredError | JsonWebTokenError
  }
};

module.exports = ensureAuthorization;
