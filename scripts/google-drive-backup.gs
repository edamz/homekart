/**
 * Weekly HomeKart backup to Google Drive.
 *
 * Runs in your own Google account at script.google.com, not in the app.
 * 1. Paste this file into a new project.
 * 2. In Project Settings > Script Properties, add:
 *      HOMEKART_URL  your app's address, such as https://your-app.vercel.app
 *      BACKUP_KEY    the same value as BACKUP_API_SECRET in Vercel
 * 3. Choose "setup" at the top and press Run.
 *
 * If a weekly run fails, Google emails you.
 */
const FOLDER_NAME = 'HomeKart Backups';
const KEEP_BACKUPS = 52;

function setup() {
  backup(); // First, so a wrong address or key stops here.
  ScriptApp.getProjectTriggers()
    .filter((trigger) => trigger.getHandlerFunction() === 'backup')
    .forEach((trigger) => ScriptApp.deleteTrigger(trigger));
  ScriptApp.newTrigger('backup').timeBased().onWeekDay(ScriptApp.WeekDay.FRIDAY).atHour(3).create();
  console.log('Done. A backup will run every Friday.');
}

function backup() {
  const props = PropertiesService.getScriptProperties();
  const url = (props.getProperty('HOMEKART_URL') || '').trim().replace(/\/+$/, '');
  const key = (props.getProperty('BACKUP_KEY') || '').trim();
  if (!url.startsWith('https://') || !key) {
    throw new Error('Add HOMEKART_URL (starting with https://) and BACKUP_KEY in Script Properties.');
  }

  const response = UrlFetchApp.fetch(url + '/api/backup', {
    headers: { 'x-backup-key': key },
    followRedirects: false,
    muteHttpExceptions: true,
  });
  const text = response.getContentText('UTF-8');
  if (response.getResponseCode() !== 200 || !text.replace(/^\uFEFF/, '').startsWith('List,Month,')) {
    throw new Error(
      'Backup failed (' + response.getResponseCode() + '): ' + text.slice(0, 200)
    );
  }

  const folder = getFolder_(props);
  const day = Utilities.formatDate(new Date(), 'Indian/Maldives', 'yyyy-MM-dd');
  const file = folder.createFile('homekart-' + day + '.csv', text, 'text/csv');
  console.log('Saved ' + file.getName() + ' in "' + FOLDER_NAME + '".');
  removeOldBackups_(folder);
}

function getFolder_(props) {
  const id = props.getProperty('FOLDER_ID');
  if (id) {
    try {
      const saved = DriveApp.getFolderById(id);
      if (!saved.isTrashed()) return saved;
    } catch (err) {
      // Deleted by hand, so make a new one.
    }
  }
  const folder = DriveApp.createFolder(FOLDER_NAME);
  props.setProperty('FOLDER_ID', folder.getId());
  return folder;
}

/** Moves all but the newest backups to the Drive bin. Other files are left alone. */
function removeOldBackups_(folder) {
  const backups = [];
  const files = folder.getFiles();
  while (files.hasNext()) {
    const file = files.next();
    if (/^homekart-\d{4}-\d{2}-\d{2}\.csv$/.test(file.getName())) backups.push(file);
  }
  backups
    .sort((a, b) => b.getDateCreated() - a.getDateCreated())
    .slice(KEEP_BACKUPS)
    .forEach((file) => file.setTrashed(true));
}
