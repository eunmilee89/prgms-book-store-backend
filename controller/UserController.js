const conn = require("../mariadb");
const { StatusCodes } = require("http-status-codes");
const crypto = require("crypto");
const {
  REFRESH_TOKEN_DAYS,
  signAccessToken,
  createRefreshToken,
  hashRefreshToken,
  setRefreshCookie,
  clearRefreshCookie,
  getRefreshToken,
} = require("../token");

const hash = (password, salt) =>
  crypto.pbkdf2Sync(password, salt, 10000, 10, "sha512").toString("base64");

const join = (req, res) => {
  const { email, password } = req.body;

  const salt = crypto.randomBytes(10).toString("base64");
  const hashPassword = hash(password, salt);

  const sql = "INSERT INTO users (email, password, salt) VALUES (?, ?, ?)";
  const values = [email, hashPassword, salt];
  conn.query(sql, values, (err, result) => {
    if (err) {
      console.log(err);
      if (err.code === "ER_DUP_ENTRY") {
        return res
          .status(StatusCodes.CONFLICT)
          .json({ message: "이미 가입된 이메일입니다." });
      }
      return res.status(StatusCodes.BAD_REQUEST).end();
    }

    return res.status(StatusCodes.CREATED).json({ message: "회원가입 완료" });
  });
};

const login = (req, res) => {
  const { email, password } = req.body;

  const sql = "SELECT * FROM users WHERE email = ?";
  conn.query(sql, email, (err, result) => {
    if (err) {
      console.log(err);
      return res.status(StatusCodes.BAD_REQUEST).end();
    }

    const loginUser = result[0];

    if (!loginUser) {
      return res.status(StatusCodes.UNAUTHORIZED).end();
    }

    const hashPassword = hash(password, loginUser.salt);

    if (loginUser.password !== hashPassword) {
      return res.status(StatusCodes.UNAUTHORIZED).end();
    }

    conn.query(
      "DELETE FROM refreshTokens WHERE user_id = ? AND expires_at <= NOW()",
      [loginUser.id],
      (err) => {
        if (err) console.log(err);
      },
    );

    const refreshToken = createRefreshToken();
    const insertSql = `INSERT INTO refreshTokens (user_id, token_hash, expires_at)
      VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? DAY))`;
    const values = [
      loginUser.id,
      hashRefreshToken(refreshToken),
      REFRESH_TOKEN_DAYS,
    ];
    conn.query(insertSql, values, async (err) => {
      if (err) {
        console.log(err);
        return res.status(StatusCodes.INTERNAL_SERVER_ERROR).end();
      }

      setRefreshCookie(res, refreshToken);
      return res
        .status(StatusCodes.OK)
        .json({ accessToken: await signAccessToken(loginUser) });
    });
  });
};

const refresh = (req, res) => {
  const unauthorized = () =>
    res
      .status(StatusCodes.UNAUTHORIZED)
      .json({ message: "로그인이 필요합니다." });

  const oldToken = getRefreshToken(req);
  if (!oldToken) return unauthorized();

  const newToken = createRefreshToken();
  const newHash = hashRefreshToken(newToken);

  const sql = `UPDATE refreshTokens
    SET token_hash = ?, expires_at = DATE_ADD(NOW(), INTERVAL ? DAY)
    WHERE token_hash = ? AND expires_at > NOW()`;
  const values = [newHash, REFRESH_TOKEN_DAYS, hashRefreshToken(oldToken)];
  conn.query(sql, values, (err, result) => {
    if (err) {
      console.log(err);
      return res.status(StatusCodes.INTERNAL_SERVER_ERROR).end();
    }
    if (result.affectedRows === 0) return unauthorized();

    const userSql = `SELECT users.id, users.email
      FROM refreshTokens JOIN users ON refreshTokens.user_id = users.id
      WHERE token_hash = ?`;
    conn.query(userSql, [newHash], async (err, users) => {
      if (err) {
        console.log(err);
        return res.status(StatusCodes.INTERNAL_SERVER_ERROR).end();
      }
      if (!users[0]) return unauthorized();

      setRefreshCookie(res, newToken);
      return res
        .status(StatusCodes.OK)
        .json({ accessToken: await signAccessToken(users[0]) });
    });
  });
};

const logout = (req, res) => {
  const done = () => {
    clearRefreshCookie(res);
    return res.status(StatusCodes.OK).json({ message: "로그아웃 완료" });
  };

  const token = getRefreshToken(req);
  if (!token) return done();

  const sql = "DELETE FROM refreshTokens WHERE token_hash = ?";
  conn.query(sql, [hashRefreshToken(token)], (err) => {
    if (err) {
      console.log(err);
      return res.status(StatusCodes.INTERNAL_SERVER_ERROR).end();
    }
    return done();
  });
};

const passwordResetRequest = (req, res) => {
  const { email } = req.body;

  const sql = "SELECT * FROM users WHERE email = ?";
  conn.query(sql, email, (err, result) => {
    if (err) {
      console.log(err);
      return res.status(StatusCodes.BAD_REQUEST).end();
    }

    const user = result[0];
    if (user) {
      return res.status(StatusCodes.OK).json({ email });
    } else {
      return res.status(StatusCodes.UNAUTHORIZED).end();
    }
  });
};

const passwordReset = (req, res) => {
  const { email, password } = req.body;

  const salt = crypto.randomBytes(10).toString("base64");
  const hashPassword = hash(password, salt);

  const sql = "UPDATE users SET password = ?, salt = ? WHERE email = ?";
  const values = [hashPassword, salt, email];
  conn.query(sql, values, (err, result) => {
    if (err) {
      console.log(err);
      return res.status(StatusCodes.BAD_REQUEST).end();
    }

    if (result.affectedRows === 0) {
      return res.status(StatusCodes.BAD_REQUEST).end();
    }

    const deleteSql =
      "DELETE FROM refreshTokens WHERE user_id = (SELECT id FROM users WHERE email = ?)";
    conn.query(deleteSql, [email], (err) => {
      if (err) {
        console.log(err);
        return res.status(StatusCodes.INTERNAL_SERVER_ERROR).end();
      }
      return res.status(StatusCodes.OK).json({ message: "비밀번호 변경 완료" });
    });
  });
};

module.exports = {
  join,
  login,
  refresh,
  logout,
  passwordResetRequest,
  passwordReset,
};
