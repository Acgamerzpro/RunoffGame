const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Metro crawls the whole project, including CMake output in
// node_modules/<pkg>/android/build. Those directories contain symlinked .so
// files, and readlink() on them fails on Windows (EINVAL), which crashes the
// file map. They never hold JS, so keep the crawler out of them.
const nativeBuildOutput = /[\\/](android|ios)[\\/](build|\.cxx)[\\/]/;
const blockList = Array.isArray(config.resolver.blockList)
  ? config.resolver.blockList
  : [config.resolver.blockList].filter(Boolean);

config.resolver.blockList = [...blockList, nativeBuildOutput];

module.exports = config;
