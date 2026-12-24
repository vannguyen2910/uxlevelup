// Saves each finished self-assessment as one Markdown file in a private Drive folder.
// Setup and deploy steps: README.md next to this file in the website repo.
// shortcut: anyone who finds the URL can post files, add a rate limit if spam appears

const MAX_BODY = 200000;
const TIME_ZONE = 'Asia/Ho_Chi_Minh';
const SHARE_START = '<!-- share:';
const SHARE_END = ' -->';

function doPost(e) {
  try {
    const body = e.postData.contents;
    if (body.length > MAX_BODY) return reply({ error: 'too large' });
    const input = JSON.parse(body);
    if (!isValid(input)) return reply({ error: 'invalid' });

    const props = PropertiesService.getScriptProperties();
    const code = Utilities.getUuid().replace(/-/g, '').slice(0, 8);
    // Escaped so a name containing "-->" cannot close the comment early.
    const share = JSON.stringify(input.share).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
    const file = DriveApp.getFolderById(props.getProperty('REPORTS_FOLDER_ID')).createFile(
      fileName(input.share, code),
      input.report + '\n' + SHARE_START + share + SHARE_END + '\n',
      'text/markdown'
    );
    props.setProperty('r_' + code, file.getId());
    return reply({ code: code });
  } catch (err) {
    console.error(err);
    return reply({ error: 'server' });
  }
}

// Returns only the share line. The email and notes in the rest of the file stay private.
function doGet(e) {
  try {
    const code = e.parameter.code || '';
    const fileId = /^[A-Za-z0-9]{8}$/.test(code)
      && PropertiesService.getScriptProperties().getProperty('r_' + code);
    if (!fileId) return reply({ error: 'not found' });
    const text = DriveApp.getFileById(fileId).getBlob().getDataAsString();
    const start = text.lastIndexOf(SHARE_START) + SHARE_START.length;
    return reply({ data: JSON.parse(text.slice(start, text.indexOf(SHARE_END, start))) });
  } catch (err) {
    console.error(err);
    return reply({ error: 'server' });
  }
}

function isValid(input) {
  return !!input && typeof input.report === 'string' && !!input.report
    && !!input.share && typeof input.share.name === 'string' && !!input.share.name.trim()
    && Number.isFinite(input.share.completedAt);
}

function fileName(share, code) {
  const date = Utilities.formatDate(new Date(share.completedAt), TIME_ZONE, 'yyyy-MM-dd');
  const name = share.name.replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return date + ' ' + name + ' (' + code + ').md';
}

function reply(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
