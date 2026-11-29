module.exports = ({ config }) => ({
  ...config,
  ios: {
    ...config.ios,
    ...(process.env.CYNDENTE_IOS_BUILD_NUMBER
      ? { buildNumber: process.env.CYNDENTE_IOS_BUILD_NUMBER }
      : {}),
  },
});
