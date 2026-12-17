const mysql = require('mysql2/promise');
require('dotenv').config();

// Connexion unique à MySQL
const pool = mysql.createPool({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

/**
 * Vérifie si un utilisateur a suffisamment de tickets pour créer un serveur.
 * @param {string} userId - ID Discord de l'utilisateur
 * @param {boolean} needsMax - true si demande > 12 slots
 * @returns {boolean} - true si l'utilisateur a les tickets requis
 */
async function verifyTickets(userId, needsMax) {
    try {
        const [rows] = await pool.execute("SELECT ticket_min, ticket_max FROM users WHERE discord_id = ?", [userId]);
        if (rows.length === 0) return false;

        const { ticket_min, ticket_max } = rows[0];
        return needsMax ? ticket_max > 0 : ticket_min > 0;
    } catch (error) {
        console.error("Erreur MySQL:", error);
        return false;
    }
}

module.exports = { verifyTickets };
