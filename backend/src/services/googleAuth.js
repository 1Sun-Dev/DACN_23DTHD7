const { OAuth2Client } = require('google-auth-library');

let client = null;

/**
 * Xác minh ID token (credential) do Google Identity Services trả về ở trình duyệt.
 * Kiểm tra chữ ký, hạn dùng, issuer và audience = GOOGLE_CLIENT_ID.
 * Tách thành object riêng để test có thể thay hàm verifyIdToken.
 */
const googleAuth = {
  isConfigured() {
    return Boolean(process.env.GOOGLE_CLIENT_ID);
  },

  /**
   * @param {string} idToken
   * @returns {Promise<{ sub: string, email: string, email_verified: boolean, name?: string, picture?: string }>}
   */
  async verifyIdToken(idToken) {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!client) client = new OAuth2Client(clientId);
    const ticket = await client.verifyIdToken({ idToken, audience: clientId });
    return ticket.getPayload();
  }
};

module.exports = googleAuth;
