const { withXcodeProject } = require('@expo/config-plugins');
module.exports = function withIosBuildNumber(config) {
  return withXcodeProject(config, config => {
    const number = config.ios?.buildNumber;
    if (!number) return config;
    if (!/^\d+$/.test(number)) throw new Error('Invalid iOS build number');
    const project = config.modResults;
    const targets = project.pbxNativeTargetSection();
    const lists = project.pbxXCConfigurationList();
    const configurations = project.pbxXCBuildConfigurationSection();
    let updated = 0;
    for (const target of Object.values(targets)) {
      if (!target || typeof target !== 'object' || String(target.productType).replace(/"/g, '') !== 'com.apple.product-type.application') continue;
      const list = lists[target.buildConfigurationList];
      for (const ref of list.buildConfigurations) {
        configurations[ref.value].buildSettings.CURRENT_PROJECT_VERSION = number;
        updated++;
      }
    }
    if (!updated) throw new Error('No application build configurations found');
    return config;
  });
};
