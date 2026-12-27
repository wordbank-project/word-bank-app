// Raises every pod's iOS deployment target to at least the app's own. Xcode 27 refuses
// targets below iOS 15, and some pods still ask for less (SDWebImage asks for 9.0). A pod
// can't run on an older iOS than the app anyway, so this changes no supported devices.
// A plugin, not an edit in ios/: prebuild writes a new Podfile each time.

const { withPodfile } = require('expo/config-plugins');

const MARKER = '# with-pods-deployment-target';
const ANCHOR = 'post_install do |installer|';

/**
 * Builds the Ruby that raises the pods' deployment targets.
 *
 * @param {string} minimum - The lowest iOS version a pod may target, e.g. "16.0".
 * @returns {string} The Ruby code, to go at the start of the Podfile's post_install block.
 */
function podfileSnippet(minimum) {
    return `
    ${MARKER}
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |build_config|
        current = build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
        if current.nil? || Gem::Version.new(current) < Gem::Version.new('${minimum}')
          build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '${minimum}'
        end
      end
    end`;
}

/**
 * Adds the deployment target fix to the Podfile's post_install block.
 *
 * @param {import('expo/config').ExpoConfig} config - The app config.
 * @param {{ minimum: string }} options - The lowest iOS version for pods: the app's own deployment target.
 * @returns {import('expo/config').ExpoConfig} The config with the Podfile change.
 */
function withPodsDeploymentTarget(config, { minimum }) {
    if (!minimum) {
        throw new Error('with-pods-deployment-target: pass the app\'s deployment target as `minimum`.');
    }
    return withPodfile(config, (podfileConfig) => {
        const podfile = podfileConfig.modResults.contents;
        if (podfile.includes(MARKER)) {
            return podfileConfig;
        }
        if (!podfile.includes(ANCHOR)) {
            throw new Error(`with-pods-deployment-target: no "${ANCHOR}" in the Podfile.`);
        }
        podfileConfig.modResults.contents = podfile.replace(ANCHOR, ANCHOR + podfileSnippet(minimum));
        return podfileConfig;
    });
}

module.exports = withPodsDeploymentTarget;
