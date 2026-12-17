const AWS = require("aws-sdk");
require("dotenv").config();

const dynamoDbClient = new AWS.DynamoDB.DocumentClient({
  region: process.env.AWS_REGION,
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY_ID,
});

let localDatabase = {};

/**
 * Enregistre une tâche ECS dans DynamoDB et en local.
 */
const registerECSTask = async (taskArn, publicIpAddress, typeServer, token, channelId, userId) => {
  const item = {
    taskId: taskArn,
    publicIpAddress,
    token,
    creationDate: Date.now(),
    channelId,
    typeServer,
    userId,
  };

  await dynamoDbClient.put({
    TableName: process.env.AWS_DYNAMODB_TABLE_NAME,
    Item: item,
  }).promise();

  localDatabase[taskArn] = item;
  return localDatabase;
};

/**
 * Supprime une tâche ECS de DynamoDB et de la base locale.
 */
const deleteEcsTask = async (taskArn) => {
  await dynamoDbClient.delete({
    TableName: process.env.AWS_DYNAMODB_TABLE_NAME,
    Key: { taskId: taskArn },
  }).promise();

  delete localDatabase[taskArn];
  return localDatabase;
};

/**
 * Recharge les tâches ECS depuis DynamoDB dans la base locale.
 */
const getECSTasks = async () => {
  const { Items = [] } = await dynamoDbClient.scan({
    TableName: process.env.AWS_DYNAMODB_TABLE_NAME,
  }).promise();

  localDatabase = {};
  for (const item of Items) {
    localDatabase[item.taskId] = item;
  }

  return localDatabase;
};

/**
 * Récupère les détails d'une tâche ECS depuis la base locale.
 */
const getTaskDetails = (taskArn) => localDatabase[taskArn];

/**
 * Récupère l'état local complet.
 */
const getLocalDatabase = () => localDatabase;

/**
 * Retourne la tâche ECS active pour un utilisateur donné.
 */
const getActiveTaskForUser = (userId) =>
  Object.values(localDatabase).find(task => task.userId === userId) || null;

module.exports = {
  registerECSTask,
  deleteEcsTask,
  getECSTasks,
  getLocalDatabase,
  getTaskDetails,
  getActiveTaskForUser,
};
