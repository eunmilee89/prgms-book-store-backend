const express = require("express");
const router = express.Router();
const {
  join,
  login,
  refresh,
  logout,
  passwordResetRequest,
  passwordReset,
} = require("../controller/UserController");
router.use(express.json());

router.post("/join", join);

router.post("/login", login);

router.post("/refresh", refresh);

router.post("/logout", logout);

router.post("/reset", passwordResetRequest);

router.put("/reset", passwordReset);

module.exports = router;
