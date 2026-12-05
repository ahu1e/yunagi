// Invoked by the release job only after validation and packaging succeed.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

module.exports = async function publishRelease({github, context, core, root = process.cwd()}) {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const version = manifest.version;
  if (!/^\d+\.\d+\.\d+$/.test(version) || pkg.version !== version) throw Error('Release versions do not match');
  const tag = `v${version}`, filename = `yunagi-${version}.zip`;
  const archivePath = path.join(root, '.release', 'dist', filename);
  const checksumPath = archivePath + '.sha256';
  const archive = fs.readFileSync(archivePath), checksum = fs.readFileSync(checksumPath);
  const digest = crypto.createHash('sha256').update(archive).digest('hex');
  if (checksum.toString('utf8').trim() !== `${digest}  ${filename}`) throw Error('Release checksum does not match the archive');
  const history = fs.readFileSync(path.join(root, 'RELEASE.md'), 'utf8');
  const start = history.indexOf(`## ${version} — `);
  if (start < 0) throw Error('Release notes are missing');
  const end = history.indexOf('\n## ', start + 3);
  const notes = history.slice(start, end < 0 ? undefined : end).replace(/^##[^\n]*\n/, '').trim();
  const body = `${notes}\n\n### Обновление\n\nСкачайте \`${filename}\`, распакуйте в папку расширения, нажмите **Обновить** на карточке yunagi в \`chrome://extensions\` и откройте новую вкладку. Контрольная сумма SHA-256 приложена.\n`;
  const {owner, repo} = context.repo;
  const releases = await github.rest.repos.listReleases({owner, repo, per_page: 100});
  let release = releases.data.find(item => item.tag_name === tag);
  if (release && !release.draft) { core.info(`${tag} is already published`); return; }
  if (!release) release = (await github.rest.repos.createRelease({owner, repo, tag_name: tag, target_commitish: context.sha, name: `yunagi ${version}`, body, draft: true, prerelease: false})).data;
  const existing = (await github.rest.repos.listReleaseAssets({owner, repo, release_id: release.id, per_page: 100})).data;
  for (const [name, data, contentType] of [[filename, archive, 'application/zip'], [filename + '.sha256', checksum, 'text/plain']]) {
    const expected = `sha256:${crypto.createHash('sha256').update(data).digest('hex')}`;
    let asset = existing.find(item => item.name === name);
    if (asset && (asset.state !== 'uploaded' || asset.size !== data.length || asset.digest !== expected)) {
      await github.rest.repos.deleteReleaseAsset({owner, repo, asset_id: asset.id}); asset = null;
    }
    if (!asset) asset = (await github.rest.repos.uploadReleaseAsset({owner, repo, release_id: release.id, name, data, headers: {'content-type': contentType, 'content-length': data.length}})).data;
    if (asset.state !== 'uploaded' || asset.size !== data.length || (asset.digest && asset.digest !== expected)) throw Error(`Uploaded asset verification failed: ${name}`);
  }
  const published = await github.rest.repos.updateRelease({owner, repo, release_id: release.id, body, draft: false, prerelease: false, make_latest: 'true'});
  core.info(`Published ${published.data.html_url}`);
};
