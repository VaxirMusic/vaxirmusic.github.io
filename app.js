"use strict";
const languageButton = document.getElementById("language");
let language = "en";
try {
  language = localStorage.getItem("vaxirmusic-language") === "th" ? "th" : "en";
} catch {}
function setLanguage(next) {
  language = next;
  document.documentElement.lang = language;
  document.querySelectorAll("[data-en][data-th]").forEach((element) => {
    element.textContent = element.dataset[language];
  });
  languageButton.innerHTML =
    (language === "en" ? "ไทย" : "EN") + ' <span aria-hidden="true">↗</span>';
  languageButton.setAttribute(
    "aria-label",
    language === "en" ? "Switch to Thai" : "เปลี่ยนเป็นภาษาอังกฤษ",
  );
  try {
    localStorage.setItem("vaxirmusic-language", language);
  } catch {}
}
languageButton.addEventListener("click", () =>
  setLanguage(language === "en" ? "th" : "en"),
);
setLanguage(language);

// Website downloads and the installed app share the public release repository.
const websiteRepository = "VaxirMusic/vaxirmusic.github.io";
const appRepository = websiteRepository;
const versionLabel = document.getElementById("release-version");
const sizeLabel = document.getElementById("release-size");
let displayedVersion = parseReleaseVersion(
  versionLabel.textContent.replace(/^Version /, ""),
);
let displayedSource = "static";

function parseReleaseVersion(value) {
  if (typeof value !== "string" || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value)) {
    throw new Error("Invalid release version");
  }
  const parts = value.split(".").map(Number);
  if (parts.some((part) => !Number.isSafeInteger(part) || part > 65535)) {
    throw new Error("Invalid release version");
  }
  return parts;
}

function compareReleaseVersions(first, second) {
  for (let index = 0; index < first.length; index++) {
    if (first[index] !== second[index]) return first[index] > second[index] ? 1 : -1;
  }
  return 0;
}

function validAssetSize(size, maximum) {
  return Number.isSafeInteger(size) && size > 0 && size <= maximum;
}

function websiteRelease(release) {
  parseReleaseVersion(release.version);
  const base = `https://github.com/${websiteRepository}/releases/`;
  const trustedDownload = `${base}latest/download/setup.exe`;
  if (!validAssetSize(release.size_bytes, 1024 ** 3) ||
      typeof release.sha256 !== "string" || !/^[a-fA-F0-9]{64}$/.test(release.sha256) ||
      release.download_url !== trustedDownload) {
    throw new Error("Invalid website release");
  }
  return {
    version: release.version,
    size: release.size_bytes,
    download: trustedDownload,
    checksum: `${base}latest/download/setup.sha256`,
    releases: `${base}tag/v${release.version}`,
    released: release.released,
    sha256: release.sha256.toLowerCase(),
  };
}

function sourceRelease(release) {
  if (release.draft !== false || release.prerelease !== false ||
      typeof release.tag_name !== "string" || !release.tag_name.startsWith("v") ||
      !Array.isArray(release.assets)) {
    throw new Error("Invalid stable release");
  }
  const version = release.tag_name.slice(1);
  parseReleaseVersion(version);
  const base = `https://github.com/${appRepository}/releases/download/${release.tag_name}/`;
  const installer = release.assets.filter((asset) => asset.name === "setup.exe");
  const checksum = release.assets.filter((asset) => asset.name === "setup.sha256");
  if (installer.length !== 1 || checksum.length !== 1 ||
      installer[0].state !== "uploaded" || checksum[0].state !== "uploaded" ||
      installer[0].browser_download_url !== `${base}setup.exe` ||
      checksum[0].browser_download_url !== `${base}setup.sha256` ||
      !validAssetSize(installer[0].size, 1024 ** 3) || !validAssetSize(checksum[0].size, 65536)) {
    throw new Error("Release downloads are not ready");
  }
  const digest = installer[0].digest;
  if (digest != null && (typeof digest !== "string" || !/^sha256:[a-fA-F0-9]{64}$/.test(digest))) {
    throw new Error("Invalid release checksum");
  }
  return {
    version,
    size: installer[0].size,
    download: `${base}setup.exe`,
    checksum: `${base}setup.sha256`,
    releases: `https://github.com/${appRepository}/releases/tag/${release.tag_name}`,
    released: typeof release.published_at === "string" ? release.published_at.slice(0, 10) : "",
    sha256: digest ? digest.slice(7).toLowerCase() : "",
  };
}

function displayRelease(release, source) {
  const version = parseReleaseVersion(release.version);
  const comparison = compareReleaseVersions(version, displayedVersion);
  if (comparison < 0 || (comparison === 0 &&
      (source === "source" || displayedSource === "source"))) return;
  // Apply version, size, and all links together; a slower local response must
  // never replace a newer source release that has already been displayed.
  document.querySelectorAll(".download-link").forEach((link) => {
    link.href = release.download;
  });
  document.querySelector(".checksum-link").href = release.checksum;
  document.querySelector(".releases-link").href = release.releases;
  versionLabel.textContent = "Version " + release.version;
  sizeLabel.textContent = (release.size / 1000000).toFixed(1) + " MB";
  const metadata = document.querySelector(".release-meta");
  metadata.dataset.releaseDate = release.released || "";
  metadata.dataset.releaseSha256 = release.sha256;
  displayedVersion = version;
  displayedSource = source;
}

async function loadRelease(url, parse, source) {
  try {
    const response = await fetch(url, { cache: "no-cache" });
    if (!response.ok) return;
    displayRelease(parse(await response.json()), source);
  } catch {
    // The static download remains available offline and on API rate limits.
  }
}

loadRelease("release.json", websiteRelease, "website");
loadRelease(`https://api.github.com/repos/${appRepository}/releases/latest`, sourceRelease, "source");

// The Rust edition is a separate prerelease asset, so it has its own
// metadata file and never changes the stable installer links above.
const rustVersionLabel = document.getElementById("rust-release-version");
const rustSizeLabel = document.getElementById("rust-release-size");

function rustPreviewRelease(release) {
  parseReleaseVersion(release.version);
  const base = `https://github.com/${websiteRepository}/releases/download/rust-v${release.version}/`;
  const asset = `VaxirMusic-Rust-${release.version}.zip`;
  if (!validAssetSize(release.size_bytes, 2 * 1024 ** 3) ||
      typeof release.sha256 !== "string" || !/^[a-fA-F0-9]{64}$/.test(release.sha256) ||
      release.download_url !== base + asset ||
      !validAssetSize(release.setup_size_bytes, 2 * 1024 ** 3) ||
      typeof release.setup_sha256 !== "string" || !/^[a-fA-F0-9]{64}$/.test(release.setup_sha256) ||
      release.setup_download_url !== base + "setup.exe") {
    throw new Error("Invalid Rust preview release");
  }
  return {
    version: release.version,
    size: release.size_bytes,
    setupSize: release.setup_size_bytes,
    download: base + asset,
    checksum: base + asset + ".sha256",
    setup: base + "setup.exe",
    setupChecksum: base + "setup.sha256",
  };
}

function displayRustRelease(release) {
  document.querySelectorAll(".rust-setup-link").forEach((link) => {
    link.href = release.setup;
  });
  document.querySelectorAll(".rust-setup-checksum-link").forEach((link) => {
    link.href = release.setupChecksum;
  });
  document.querySelectorAll(".rust-download-link").forEach((link) => {
    link.href = release.download;
  });
  document.querySelectorAll(".rust-checksum-link").forEach((link) => {
    link.href = release.checksum;
  });
  rustVersionLabel.textContent = "Version " + release.version;
  rustSizeLabel.textContent =
    "Installer " + (release.setupSize / 1000000).toFixed(1) + " MB · ZIP " +
    (release.size / 1000000).toFixed(1) + " MB";
}

async function loadRustRelease() {
  try {
    const response = await fetch("rust-release.json", { cache: "no-cache" });
    if (!response.ok) return;
    displayRustRelease(rustPreviewRelease(await response.json()));
  } catch {
    // The checked-in HTML links remain available offline.
  }
}

loadRustRelease();

// The Android app is published as its own prerelease with a single APK for
// phones, tablets, and Android TV, so it has separate metadata and links too.
const androidVersionLabel = document.getElementById("android-release-version");
const androidSizeLabel = document.getElementById("android-release-size");

function androidRelease(release) {
  parseReleaseVersion(release.version);
  const base = `https://github.com/${websiteRepository}/releases/download/android-v${release.version}/`;
  const asset = `VaxirMusic-Android-${release.version}.apk`;
  if (!validAssetSize(release.size_bytes, 512 * 1024 ** 2) ||
      typeof release.sha256 !== "string" || !/^[a-fA-F0-9]{64}$/.test(release.sha256) ||
      release.download_url !== base + asset) {
    throw new Error("Invalid Android release");
  }
  return {
    version: release.version,
    size: release.size_bytes,
    download: base + asset,
    checksum: base + asset + ".sha256",
  };
}

function displayAndroidRelease(release) {
  document.querySelectorAll(".android-download-link").forEach((link) => {
    link.href = release.download;
  });
  document.querySelectorAll(".android-tv-download-link").forEach((link) => {
    link.href = release.download;
  });
  document.querySelectorAll(".android-checksum-link").forEach((link) => {
    link.href = release.checksum;
  });
  androidVersionLabel.textContent = "Version " + release.version;
  androidSizeLabel.textContent = (release.size / 1000000).toFixed(1) + " MB";
}

async function loadAndroidRelease() {
  try {
    const response = await fetch("android-release.json", { cache: "no-cache" });
    if (!response.ok) return;
    displayAndroidRelease(androidRelease(await response.json()));
  } catch {
    // The checked-in HTML links remain available offline.
  }
}

loadAndroidRelease();
