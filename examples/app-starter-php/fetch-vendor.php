<?php
// Downloads one pinned version of the Commmerce UI hosted build into vendor/.
// Pinned files never change; raise the version after reading the release notes.
//   php fetch-vendor.php            (or COMMMERCE_UI_VERSION=1.29.0 php fetch-vendor.php)
// Every file is checked against vendor-integrity.json (SHA-256 per version) before it is written: a file that doesn't
// match, or a version the manifest doesn't list, stops the download and nothing unchecked lands in vendor/.
// COMMMERCE_UI_CDN points at a mirror of the hosted build (same files, same hashes).

$version = getenv('COMMMERCE_UI_VERSION') ?: '1.29.0';
$cdn = rtrim(getenv('COMMMERCE_UI_CDN') ?: 'https://cdn.commmerce.com/commmerceui', '/');
$base = "$cdn/v/$version";
$manifest = json_decode((string) file_get_contents(__DIR__ . '/vendor-integrity.json'), true);
if (!is_array($manifest) || !isset($manifest[$version]) || !is_array($manifest[$version])) {
    $listed = is_array($manifest) ? implode(', ', array_keys($manifest)) : 'none';
    fwrite(STDERR, "vendor-integrity.json has no hashes for $version; use a listed version ($listed) or update the starter.\n");
    exit(1);
}
$hashes = $manifest[$version];
$download = function (string $file) use ($base, $version, $hashes): string {
    if (!isset($hashes[$file])) {
        fwrite(STDERR, "$file: not listed in vendor-integrity.json for $version\n");
        exit(1);
    }
    $bytes = @file_get_contents("$base/$file");
    if ($bytes === false) {
        fwrite(STDERR, "Could not download $base/$file\n");
        exit(1);
    }
    $sum = hash('sha256', $bytes);
    if (!hash_equals($hashes[$file], $sum)) {
        fwrite(STDERR, "$base/$file: SHA-256 $sum does not match vendor-integrity.json; not written\n");
        exit(1);
    }
    return $bytes;
};
// Download and check everything first, then write: a bad file leaves vendor/ as it was.
$files = [];
foreach (['tokens.css', 'cdn.js', 'app-bridge.js', 'fonts.css'] as $file) {
    $files[$file] = $download($file);
}
// The Poppins typeface: fonts.css and the font files it points at (fonts/*.woff2, plus the font licence).
preg_match_all('#url\([\'"]?(fonts/[\w.-]+)[\'"]?\)#', $files['fonts.css'], $m);
if ($m[1]) {
    foreach (array_unique([...$m[1], 'fonts/OFL.txt']) as $file) {
        $files[$file] = $download($file);
    }
}
@mkdir(__DIR__ . '/vendor/fonts', 0777, true);
foreach ($files as $file => $bytes) {
    file_put_contents(__DIR__ . "/vendor/$file", $bytes);
    echo "vendor/$file (v$version, sha256 ok)\n";
}
