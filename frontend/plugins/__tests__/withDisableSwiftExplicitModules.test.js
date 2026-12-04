const { addDisableExplicitModules } = require("../withDisableSwiftExplicitModules");

const PODFILE = `target 'GymIo' do
  use_expo_modules!
  post_install do |installer|
    react_native_post_install(installer, config[:reactNativePath])
  end
end
`;

describe("withDisableSwiftExplicitModules", () => {
  it("turns off Swift explicit modules for the Pods targets, at the start of post_install", () => {
    const result = addDisableExplicitModules(PODFILE);
    expect(result).toContain("build_config.build_settings['SWIFT_ENABLE_EXPLICIT_MODULES'] = 'NO'");
    expect(result.indexOf("SWIFT_ENABLE_EXPLICIT_MODULES")).toBeGreaterThan(result.indexOf("post_install do |installer|"));
    expect(result.indexOf("SWIFT_ENABLE_EXPLICIT_MODULES")).toBeLessThan(result.indexOf("react_native_post_install"));
  });

  it("is idempotent and fails loudly without a post_install block", () => {
    const once = addDisableExplicitModules(PODFILE);
    expect(addDisableExplicitModules(once)).toBe(once);
    expect(() => addDisableExplicitModules("target 'GymIo' do\nend\n")).toThrow(/post_install/);
  });
});
