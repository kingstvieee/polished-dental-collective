const withIosBuildNumber = require('./plugins/with-ios-build-number.cjs');
module.exports = ({ config }) => withIosBuildNumber({
  ...config,
  ios: {
    ...config.ios,
    ...(process.env.CYNDENTE_IOS_BUILD_NUMBER
      ? { buildNumber: process.env.CYNDENTE_IOS_BUILD_NUMBER }
      : {}),
  },
});
