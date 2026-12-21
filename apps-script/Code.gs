// Run this from the editor as the deploying account to authorize MailApp.
// It checks the quota without sending a message.
function authorizeEmail() {
  if (!PropertiesService.getScriptProperties().getProperty("EMAIL_WEBHOOK_SECRET")?.trim()) {
    throw new Error("Set EMAIL_WEBHOOK_SECRET in Script Properties first.");
  }
  console.log("Remaining recipient quota today: " + MailApp.getRemainingDailyQuota());
}

function respond_(result) {
  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

function isAddress_(value) {
  return typeof value === "string" && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(value);
}

function doPost(e) {
  let data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return respond_({ success: false, error: "INVALID_REQUEST" });
  }

  const secret = PropertiesService.getScriptProperties().getProperty("EMAIL_WEBHOOK_SECRET");
  if (!secret?.trim() || data?.secret !== secret) {
    return respond_({ success: false, error: "WEBHOOK_UNAUTHORIZED" });
  }
  if (!isAddress_(data.to) || (data.replyTo && !isAddress_(data.replyTo)) ||
      typeof data.subject !== "string" || !data.subject.trim() || /[\r\n]/.test(data.subject) ||
      (data.fromName && /[\r\n]/.test(data.fromName)) ||
      !(typeof data.text === "string" && data.text || typeof data.html === "string" && data.html)) {
    return respond_({ success: false, error: "INVALID_MESSAGE" });
  }

  try {
    if (MailApp.getRemainingDailyQuota() < 1) {
      return respond_({ success: false, error: "MAIL_QUOTA_EXCEEDED" });
    }
    const message = {
      to: data.to,
      subject: data.subject,
      body: data.text || data.subject,
      name: data.fromName || "Scholaris Academic Portal"
    };
    if (data.html) message.htmlBody = data.html;
    if (data.replyTo) message.replyTo = data.replyTo;
    MailApp.sendEmail(message);
    return respond_({ success: true, sent: true });
  } catch (err) {
    const reason = /permission|authoriz|script\.send_mail/i.test(String(err))
      ? "MAIL_AUTHORIZATION_REQUIRED" : "MAIL_SEND_FAILED";
    return respond_({ success: false, error: reason });
  }
}
