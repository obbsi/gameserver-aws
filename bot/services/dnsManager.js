// services/dnsManager.js
const axios = require('axios');
const crypto = require('crypto');
const { getUser } = require('./discord');
require('dotenv').config();

const OVH_API = 'https://eu.api.ovh.com/1.0';
const APP_KEY = process.env.OVH_APP_KEY;
const APP_SECRET = process.env.OVH_APP_SECRET;
const CONSUMER_KEY = process.env.OVH_CONSUMER_KEY;
const DOMAIN = process.env.OVH_DOMAIN;
const dnsConfigured = Boolean(APP_KEY && APP_SECRET && CONSUMER_KEY && DOMAIN);

const signRequest = (method, url, body = '') => {
  const now = Math.floor(Date.now() / 1000);
  const toSign = `${APP_SECRET}+${CONSUMER_KEY}+${method}+${OVH_API}${url}+${body}+${now}`;
  const signature = '$1$' + crypto.createHash('sha1').update(toSign).digest('hex');
  console.log(`🔐 SignRequest: ${method} ${url} @${now}`);
  return { now, signature };
};

const ovhRequest = async (method, path, data = {}) => {
  const body = method === 'GET' ? '' : JSON.stringify(data);
  const { now, signature } = signRequest(method, path, body);

  const headers = {
    'X-Ovh-Application': APP_KEY,
    'X-Ovh-Consumer': CONSUMER_KEY,
    'X-Ovh-Timestamp': now,
    'X-Ovh-Signature': signature,
    'Content-Type': 'application/json'
  };

  const url = `${OVH_API}${path}`;
  const config = { method, url, headers };
  if (method !== 'GET') config.data = data;

  console.log(`📡 OVH Request: ${method} ${url}`);
  if (method !== 'GET') console.log(`📦 Payload:`, data);

  try {
    const res = await axios(config);
    console.log(`✅ OVH Response: ${res.status} ${method} ${path}`);
    return res.data;
  } catch (err) {
    console.error(`❌ OVH Error (${method} ${path}):`, err.response?.data || err.message);
    throw err;
  }
};

const getSubdomainName = async (userId, token) => {
  const user = await getUser(userId);
  const rawName = user.user.globalName || user.user.username;

  const cleanedBase = rawName
    .toLowerCase()
    .normalize("NFD")                    // enlève accents
    .replace(/[\u0300-\u036f]/g, "")     // diacritiques
    .replace(/[^a-z0-9]+/g, '-')         // tout sauf alphanum → -
    .replace(/^-+|-+$/g, '')             // débuts/fins en -
    .substring(0, 30);                   // pour pas dépasser OVH

  const base = cleanedBase || 'user'; // fallback
  const name = `${base}-${token.substring(0, 4)}`;
  
  console.log(`🔧 Generated subdomain name: ${name}`);
  return name;
};


const createSubdomain = async (userId, token, targetIp) => {
  if (!dnsConfigured) return;

  const subdomain = await getSubdomainName(userId, token);
  const fullDomain = `${subdomain}.${DOMAIN}`;
  console.log(`🌐 Creating subdomain: ${fullDomain} -> ${targetIp}`);

  await ovhRequest('POST', `/domain/zone/${DOMAIN}/record`, {
    fieldType: 'A',
    subDomain: subdomain,
    target: targetIp,
    ttl: 60
  });

  await ovhRequest('POST', `/domain/zone/${DOMAIN}/refresh`);

  console.log(`✅ Subdomain created: ${fullDomain}`);
  return fullDomain;
};

const deleteSubdomain = async (userId, token) => {
  if (!dnsConfigured) return;

  const subdomain = await getSubdomainName(userId, token);
  console.log(`🗑️ Deleting subdomain: ${subdomain}.${DOMAIN}`);

  const recordIds = await ovhRequest('GET', `/domain/zone/${DOMAIN}/record?fieldType=A&subDomain=${subdomain}`);
  if (!Array.isArray(recordIds) || recordIds.length === 0) {
    console.log(`ℹ️ No records found for ${subdomain}.${DOMAIN}`);
    return;
  }

  for (const id of recordIds) {
    await ovhRequest('DELETE', `/domain/zone/${DOMAIN}/record/${id}`);
    console.log(`✅ Record deleted: ${id}`);
  }

  await ovhRequest('POST', `/domain/zone/${DOMAIN}/refresh`);
  console.log(`🔄 Zone refreshed after deletion of ${subdomain}.${DOMAIN}`);
};

module.exports = {
  createSubdomain,
  deleteSubdomain,
};
