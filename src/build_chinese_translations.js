const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

// Read source strings extracted from original binary
const stringsPath = path.join(__dirname, 'soulseek_strings.json');
const sourceList = JSON.parse(fs.readFileSync(stringsPath, 'utf8'));

const globalDict = {
  "Ok": "确定",
  "Cancel": "取消",
  "Clear": "清除",
  "Save": "保存",
  "Edit": "编辑",
  "Add": "添加",
  "Remove": "移除",
  "Change": "更改",
  "Delete": "删除",
  "Close": "关闭",
  "Search": "搜索",
  "User": "用户",
  "Users": "用户",
  "File": "文件",
  "Files": "文件",
  "Folder": "文件夹",
  "Folders": "文件夹",
  "Size": "大小",
  "Status": "状态",
  "Progress": "进度",
  "Attributes": "属性",
  "Transfers": "传输",
  "Downloads": "下载",
  "Uploads": "上传",
  "Downloading": "正在下载",
  "Uploading": "正在上传",
  "Queued": "排队中",
  "Paused": "已暂停",
  "Complete": "已完成",
  "Aborted": "已中止",
  "Cancelled": "已取消",
  "Connecting": "正在连接",
  "Denied": "被拒绝",
  "Banned": "已被封禁",
  "Kbs": "KB/s",
  "K/s": "KB/s",
  "Kilobytes Per Second": "KB/秒",
  "Kilobytes": "KB",
  "minutes": "分钟",
  "seconds": "秒",
  "Yes": "是",
  "No": "否",
  "Y": "是",
  "Form": "窗体",
  "Dialog": "对话框",
  "General": "常规",
  "Options": "选项",
  "Login": "登录",
  "Username": "用户名",
  "Password": "密码",
  "Default Colors": "默认颜色",
  "Default Font": "默认字体",
  "Default Sound:": "默认提示音：",
  "Select File": "选择文件",
  "Select Picture": "选择头像图片",
  "User Info": "用户信息",
  "User List": "好友列表",
  "Rooms": "聊天室",
  "Chat": "聊天",
  "Chat Log": "聊天记录",
  "Diagnostics": "诊断",
  "File Sharing": "文件共享",
  "UI": "界面"
};

const filterHelpHtml = `<!DOCTYPE HTML PUBLIC "-//W3C//DTD HTML 4.0//EN" "http://www.w3.org/TR/REC-html40/strict.dtd">
<html><head><meta name="qrichtext" content="1" /><style type="text/css">
p, li { white-space: pre-wrap; }
</style></head><body style=" font-family:'.Lucida Grande UI'; font-size:13pt; font-weight:400; font-style:normal;">
<p style=" margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px;"><span style=" font-size:12pt;">Soulseek 结果过滤器支持使用空格分隔的过滤词。只有包含所有过滤词的文件或文件夹才会显示。例如：</span></p>
<p style="-qt-paragraph-type:empty; margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px; font-size:12pt;"><br /></p>
<p style=" margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px;"><span style=" font-size:12pt;">lackluster container</span></p>
<p style="-qt-paragraph-type:empty; margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px; font-size:12pt;"><br /></p>
<p style=" margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px;"><span style=" font-size:12pt;">将仅显示文件名或所在文件夹名称中同时包含 &quot;lackluster&quot; 和 &quot;container&quot; 的文件。</span></p>
<p style="-qt-paragraph-type:empty; margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px; font-size:12pt;"><br /></p>
<p style=" margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px;"><span style=" font-size:12pt;">以减号 (-) 开头的词为排除项。例如：</span></p>
<p style="-qt-paragraph-type:empty; margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px; font-size:12pt;"><br /></p>
<p style=" margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px;"><span style=" font-size:12pt;">lackluster container -bothersome</span></p>
<p style="-qt-paragraph-type:empty; margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px; font-size:12pt;"><br /></p>
<p style=" margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px;"><span style=" font-size:12pt;">将排除名称或目录中包含 &quot;bothersome&quot; 的文件。</span></p>
<p style="-qt-paragraph-type:empty; margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px; font-size:12pt;"><br /></p>
<p style=" margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px;"><span style=" font-size:12pt;">此外，支持以下高级属性过滤指令：</span></p>
<p style="-qt-paragraph-type:empty; margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px; font-size:12pt;"><br /></p>
<p style=" margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px;"><span style=" font-size:12pt; font-weight:600;">minbitrate</span><span style=" font-size:12pt;">:</span><span style=" font-size:12pt; font-style:italic;">数字</span><span style=" font-size:12pt;">（最低音频比特率）</span></p>
<p style=" margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px;"><span style=" font-size:12pt; font-weight:600;">minfilesize</span><span style=" font-size:12pt;">:</span><span style=" font-size:12pt; font-style:italic;">数字</span><span style=" font-size:12pt;">（最小文件大小，单位 MB）</span></p>
<p style=" margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px;"><span style=" font-size:12pt; font-weight:600;">minfilesinfolder</span><span style=" font-size:12pt;">:</span><span style=" font-size:12pt; font-style:italic;">数字</span><span style=" font-size:12pt;">（文件夹最少文件数）</span></p>
<p style=" margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px;"><span style=" font-size:12pt; font-weight:600;">isvbr</span><span style=" font-size:12pt;">（仅显示动态比特率 VBR 音频）</span></p>
<p style=" margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px;"><span style=" font-size:12pt; font-weight:600;">iscbr</span><span style=" font-size:12pt;">（仅显示固定比特率 CBR 音频）</span></p>
<p style="-qt-paragraph-type:empty; margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px; font-size:12pt;"><br /></p>
<p style=" margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px;"><span style=" font-size:12pt;">支持的简写：</span><span style=" font-size:12pt; font-weight:600;">mbr</span><span style=" font-size:12pt;"> 代替 minbitrate，</span><span style=" font-size:12pt; font-weight:600;">mfs</span><span style=" font-size:12pt;"> 代替 minfilesize，</span><span style=" font-size:12pt; font-weight:600;">mfif</span><span style=" font-size:12pt;"> 代替 minfilesinfolder。</span></p>
<p style="-qt-paragraph-type:empty; margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px; font-size:12pt;"><br /></p>
<p style=" margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px;"><span style=" font-size:12pt;">综合示例：</span></p>
<p style=" margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px;"><span style=" font-size:12pt;">lackluster container iscbr mbr:320 mfs:10 mfif:8</span></p>
</body></html>`;

const invalidPwdHtml = `<!DOCTYPE HTML PUBLIC "-//W3C//DTD HTML 4.0//EN" "http://www.w3.org/TR/REC-html40/strict.dtd">
<html><head><meta name="qrichtext" content="1" /><style type="text/css">
p, li { white-space: pre-wrap; }
</style></head><body style=" font-family:'.SF NS Text'; font-size:13pt; font-weight:400; font-style:normal;">
<p align="center" style=" margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px;">登录失败：用户名或密码错误。如果您很长时间未登录，您的用户名可能已被系统回收并被其他用户占用。请使用下方的按钮，或通过“选项-&gt;登录”标签页上方的“登录为”按钮，使用其他用户名和密码重试。</p></body></html>`;

const supportHtml = `<!DOCTYPE HTML PUBLIC "-//W3C//DTD HTML 4.0//EN" "http://www.w3.org/TR/REC-html40/strict.dtd">
<html><head><meta name="qrichtext" content="1" /><style type="text/css">
p, li { white-space: pre-wrap; }
</style></head><body style=" font-family:'.Lucida Grande UI'; font-size:13pt; font-weight:400; font-style:normal;">
<p style=" margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px;">亲爱的 Soulseek 用户：</p>
<p style="-qt-paragraph-type:empty; margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px;"><br /></p>
<p style=" margin-top:0px; margin-bottom:0px; margin-left:0px; margin-right:0px; -qt-block-indent:0; text-indent:0px;">Soulseek 完全免费，不显示任何商业广告，也不捆绑任何多余软件。我们完全依靠广大用户的赞助支持来维持服务器网络持续运转！为感谢支持，我们在捐助页面上提供多项专属特权（如优先排队等）。</p></body></html>`;

const contextTranslations = {
  "ActionSetToolBar": {
    "%1 Days Left": "剩余 %1 天",
    "Available": "在线",
    "Away": "离开",
    "Support Soulseek!": "赞助 Soulseek！",
    "Thank you for supporting Soulseek!": "感谢您赞助 Soulseek！"
  },
  "AddSharedFolderDialog": {
    "Add Shared Folder": "添加共享文件夹",
    "Folder accessible to all user list users": "好友列表用户均可访问此文件夹",
    "Folder accessible to everyone": "所有人均可访问此文件夹",
    "Folder accessible to specific user list groups:": "指定好友分组可访问此文件夹：",
    "Folder is visible to everyone": "所有人均可见此文件夹",
    "Select &Folder": "选择文件夹(&F)",
    "Select Folder to Share": "选择要共享的文件夹"
  },
  "AddUserDialog": {
    "Add User": "添加用户",
    "User added to list.": "用户已添加到好友列表。",
    "User already in list.": "用户已在列表中。",
    "User name does not exist.": "用户名不存在。",
    "User name must not be empty.": "用户名不能为空。",
    "User name:": "用户名："
  },
  "AdminMessageDialog": {
    "Sent": "已发送",
    "SoulseekQt Admin Message": "SoulseekQt 管理员消息"
  },
  "ChangeListeningPortDialog": {
    "Cancel": "取消",
    "Change": "更改",
    "Change Listening Port": "更改监听端口",
    "Change to Listening Port Pending": "监听端口更改待生效",
    "Changes to the listening port will take effect after restarting Soulseek.": "监听端口的更改将在重启 Soulseek 后生效。",
    "Changes to the listening port will take effect after a client restart.": "监听端口的更改将在重启客户端后生效。",
    "Invalid Port Number": "无效的端口号",
    "New port:": "新端口：",
    "Port Number Not Changed": "端口号未更改",
    "Port number has not been changed.": "端口号未做任何更改。",
    "Port number must be in the range of 1 to 65535.": "端口号必须在 1 到 65535 范围内。"
  },
  "ChangePasswordDialog": {
    "Cancel": "取消",
    "Change Password": "修改密码",
    "New Password:": "新密码：",
    "Ok": "确定"
  },
  "ChatForm": {
    "Form": "聊天"
  },
  "ChatLogForm": {
    "Are you sure you want to erase the contents of this chat log?": "确定要清除此聊天记录的内容吗？",
    "Are you sure you want to erase the contents of this log?": "确定要清除此日志的内容吗？",
    "Clear log?": "清除记录？",
    "Form": "聊天记录"
  },
  "ChatsForm": {
    "Form": "聊天",
    "Message List": "消息列表"
  },
  "ColorSelectionDialog": {
    "Change": "更改",
    "Select Colors": "选择颜色"
  },
  "CompleteDownloadsForm": {
    "Form": "已完成下载"
  },
  "CreateRoomDialog": {
    "Create Room": "创建房间",
    "Create private room": "创建私密房间",
    "Create/Enter Room": "创建/进入房间"
  },
  "DataDialog": {
    "Data": "数据"
  },
  "DiagnosticsForm": {
    "Client data successfully dumped to file.": "客户端数据已成功转储至文件。",
    "Data Dump Failed": "数据转储失败",
    "Data Dump Succeeded": "数据转储成功",
    "Dump Data": "转储数据",
    "Error dumping client data to file.": "转储客户端数据至文件时发生错误。",
    "Form": "诊断",
    "Logs": "日志",
    "Show Data": "显示数据",
    "Tracked Users": "已跟踪用户",
    "Type Navigator": "类型导航器",
    "User": "用户"
  },
  "DownloadFilesInFolderDialog": {
    "All files shown.": "已显示全部文件。",
    "Cancel": "取消",
    "Download Files in Folder": "下载文件夹中的文件",
    "Download Selected": "下载选中项",
    "Filename": "文件名",
    "Queue paused": "队列已暂停",
    "Requesting list of files in folder...": "正在获取文件夹中的文件列表...",
    "Save to subfolder:": "保存到子文件夹：",
    "Select All": "全选",
    "Select None": "全不选",
    "Select Visible in Search Results": "选中在搜索结果中可见的文件"
  },
  "DownloadMenuOptions": {
    "All downloads from user complete": "该用户的所有下载完成时",
    "File download completes": "单个文件下载完成时",
    "Folder download completes": "文件夹下载完成时",
    "Notify me when...": "通知我当...",
    "Open File": "打开文件",
    "Open Folder": "打开所在文件夹",
    "Pause download": "暂停下载",
    "Pause downloads": "暂停选中的下载",
    "Re-run Search: ": "重新搜索：",
    "Remove download": "移除下载",
    "Remove downloads": "移除选中的下载",
    "Resume download": "恢复下载",
    "Resume downloads": "恢复选中的下载",
    "Retry download": "重试下载",
    "Retry downloads": "重试选中的下载"
  },
  "ExcludedExtensionsDialog": {
    "Excluded Download Extensions": "排除下载的文件扩展名",
    "New Excluded Extension": "新增排除扩展名",
    "Remove": "移除"
  },
  "FilterHelpDialog": {
    "Filter Help": "过滤器使用帮助",
    "Ok": "确定"
  },
  "FilterWordsDialog": {
    "Add": "添加",
    "Chat Filter Words": "聊天过滤词",
    "Filter Words": "过滤词列表",
    "Filtered Messages": "已过滤消息",
    "Remove": "移除"
  },
  "GiftPrivilegesDialog": {
    "Gift": "赠送",
    "Gift Privileges": "赠送特权",
    "Gift Privileges to": "赠送特权给",
    "Number of days to gift": "赠送天数"
  },
  "InvalidPasswordDialog": {
    "Invalid Username and Password": "用户名或密码错误",
    "Log In with Different Username/Password": "使用其他用户名/密码登录",
    "Ok": "确定"
  },
  "ItemLogDialog": {
    "Item Log": "条目日志"
  },
  "LogForm": {
    "Form": "日志"
  },
  "LoginAsDialog": {
    "Cancel": "取消",
    "Login": "登录",
    "Login As...": "登录为...",
    "Password": "密码",
    "Username": "用户名"
  },
  "MessageListForm": {
    "Are you sure you want to remove ALL of your chats?": "确定要删除所有私聊对话吗？",
    "Are you sure you want to remove all selected chats?": "确定要删除所有选中的私聊对话吗？",
    "Are you sure you want to remove your chat with %1?": "确定要删除与 %1 的私聊对话吗？",
    "Form": "消息列表",
    "Remove all chats?": "删除所有对话？",
    "Remove chat from list": "从列表中移除私聊",
    "Remove chat?": "删除私聊？",
    "Remove chats from list": "从列表中移除选中的私聊"
  },
  "MessageUsersDialog": {
    "All User List Users": "好友列表中的全部用户",
    "Downloading Users": "正在下载文件的用户",
    "Message Multiple Users": "向多个用户群发消息",
    "Send Message": "发送消息",
    "group: ": "分组："
  },
  "NewVersionDialog": {
    "Currently Using": "当前正在使用",
    "Dialog": "新版本提示",
    "Download": "前往下载",
    "Newest Available": "最新可用版本",
    "Skip this version": "跳过此版本"
  },
  "QObject": {
    "Y": "是"
  },
  "ReceivedSearchesForm": {
    "Form": "收到的搜索请求",
    "Match": "匹配数",
    "Pause": "暂停",
    "Resume": "恢复",
    "Search": "搜索词"
  },
  "RoomForm": {
    "Activity Alert [off]": "活跃提醒 [关]",
    "Activity Alert [on]": "活跃提醒 [开]",
    "Auto-Join [off]": "自动加入 [关]",
    "Auto-Join [on]": "自动加入 [开]",
    "Files": "文件数",
    "Form": "聊天室",
    "K/s": "速度 (KB/s)",
    "User": "用户名"
  },
  "RoomWallForm": {
    "Form": "房间留言板"
  },
  "RoomsForm": {
    "Accept Private Room Invitations": "接受私密房间邀请",
    "Are you SURE you want to give up your ownership of the %1 private room?": "您确定要放弃私密房间 %1 的所有权吗？",
    "Are you sure you want to give up your membership to the %1 private room?": "您确定要退出私密房间 %1 吗？",
    "Chat Log": "聊天记录",
    "Create Room": "创建房间",
    "Enter Room": "进入房间",
    "Form": "房间列表",
    "Give Up Membership": "退出房间",
    "Give Up Room": "放弃房间所有权",
    "Give up membership?": "确认退出房间？",
    "REALLY?": "确定放弃？",
    "Refresh Room List": "刷新房间列表",
    "Reject Private Room Invitations": "拒绝私密房间邀请",
    "Room Name": "房间名称",
    "Room Wall": "房间留言板",
    "Toggle Activity Alert": "切换活跃提醒",
    "Toggle Autojoin": "切换自动加入",
    "Users": "在线人数"
  },
  "SearchForm": {
    "Add to Wishlist": "添加到心愿单",
    "All": "全部",
    "Attributes": "属性",
    "Close All Searches": "关闭所有搜索",
    "Disable All Wish List Searches": "禁用所有心愿单搜索",
    "Discard Repeated Results": "忽略重复搜索结果",
    "Enable All Wish List Searches": "启用所有心愿单搜索",
    "Expand Folders": "展开文件夹",
    "Expand Folders [off]": "展开文件夹 [关]",
    "Expand Folders [on]": "展开文件夹 [开]",
    "Expand Users": "展开用户",
    "Expand Users [off]": "展开用户 [关]",
    "Expand Users [on]": "展开用户 [开]",
    "File": "文件",
    "Folder": "文件夹",
    "Form": "搜索",
    "Free": "空闲",
    "K/s": "速度 (KB/s)",
    "Manual Search": "手动搜索",
    "Manual Searches": "手动搜索结果",
    "Order by Available": "按空闲优先排序",
    "Order by Available [on]": "按空闲优先排序 [开]",
    "Order by Fastest": "按最快速度排序",
    "Order by Fastest [on]": "按最快速度排序 [开]",
    "Re-enter Search": "重新提交搜索",
    "Received Searches": "收到的搜索",
    "Remove Wish List Search": "移除心愿单搜索",
    "Remove from Wish List": "从心愿单中移除",
    "Room: ": "房间：",
    "Search": "搜索",
    "Search Stopped": "搜索已停止",
    "Search target:": "搜索范围：",
    "Show Repeated Results": "显示重复结果",
    "Size": "大小",
    "Stop Search": "停止搜索",
    "User": "用户名",
    "User List": "好友列表",
    "Wish List Item": "心愿单条目",
    "Wish List Search": "心愿单搜索",
    "Wish List Searches": "心愿单搜索结果",
    "Y": "是"
  },
  "SearchResultMenuOptions": {
    "Browse Folder": "浏览文件夹",
    "Download File(s)": "下载选中的文件",
    "Download Folder(s)": "下载选中的文件夹"
  },
  "SearchResultsForm": {
    "-- saved filters": "-- 已保存的过滤器",
    "Clear": "清除",
    "Default Filter": "默认过滤器",
    "Discard Repeated Results": "忽略重复结果",
    "Filter Help": "过滤器帮助",
    "Form": "搜索结果",
    "Save Filter": "保存过滤器",
    "Y": "是",
    "related searches": "相关搜索"
  },
  "ShareForm": {
    "A connection could not be successfully formed to the user. If this is happening to you a lot, <a href=\"http://tools.slsknet.org/porttest.php?port=%1\">Check here</a> to make sure that your port is open.": "无法成功连接到该用户。如果频繁出现此问题，请<a href=\"http://tools.slsknet.org/porttest.php?port=%1\">点击此处测试</a>确保您的端口已开放。",
    "Attributes": "属性",
    "Download File(s)": "下载文件",
    "Download Folder": "下载文件夹",
    "Expand Level": "展开层级",
    "Expand Level [%1]": "展开层级 [%1]",
    "Export Share To File": "导出共享列表至文件",
    "File": "文件",
    "Filter Help": "过滤器帮助",
    "Folder": "文件夹",
    "Form": "共享浏览",
    "No files returned. The user is either not sharing any files, or is sharing all of their files privately.": "未返回任何文件。该用户可能未共享任何文件，或将全部文件设为了私密共享。",
    "Queue Folder Paused": "加入暂停队列",
    "Requesting file list...": "正在获取文件列表...",
    "Size": "大小"
  },
  "SharedFilesRescannedDialog": {
    "Dialog": "共享文件重新扫描"
  },
  "SharedFolderScanningInProgressDialog": {
    "Files scanned:": "已扫描文件数：",
    "Folder Scanning in Progress": "文件夹正在扫描中",
    "Last folder scanned:": "最近扫描的文件夹：",
    "file count": "文件数",
    "last folder": "最近文件夹"
  },
  "SharesForm": {
    "Collapse All": "全部折叠",
    "Expand All": "全部展开",
    "Expand Level": "展开层级",
    "Form": "用户共享",
    "Re-Browse User": "重新浏览用户",
    "Save To File": "保存到文件",
    "Upload to": "上传至"
  },
  "SupportSoulseekDialog": {
    "Keep Soulseek Alive!": "支持 Soulseek 持续运营！",
    "Take me there!": "前往赞助！"
  },
  "TransfersForm": {
    "Aborted": "已中止",
    "Banned": "已被封禁",
    "Cancelled": "已取消",
    "Clear Complete": "清除已完成",
    "Clear Complete Downloads": "清除已完成的下载",
    "Clear Complete and Aborted": "清除已完成与已中止",
    "Clear Complete/Aborted Uploads": "清除已完成/已中止的上传",
    "Complete": "已完成",
    "Connecting": "正在连接",
    "Denied": "被拒绝",
    "Disallowed extension": "不允许的文件扩展名",
    "Downloading": "正在下载",
    "Downloads": "下载",
    "ETA": "预计剩余时间",
    "Expand Folders": "展开文件夹",
    "Expand Folders [off]": "展开文件夹 [关]",
    "Expand Folders [on]": "展开文件夹 [开]",
    "Expand Users": "展开用户",
    "Expand Users [off]": "展开用户 [关]",
    "Expand Users [on]": "展开用户 [开]",
    "File": "文件",
    "File not shared": "文件未共享",
    "File read error": "文件读取错误",
    "Finish Uploads and Quit [off]": "完成上传后退出 [关]",
    "Finish Uploads and Quit [on]": "完成上传后退出 [开]",
    "Folder": "文件夹",
    "Form": "传输",
    "Kbs": "KB/s",
    "Kilobytes Per Second": "KB/秒",
    "Limit Download Speed to": "限制下载速度至",
    "Limit Upload Speed to": "限制上传速度至",
    "Local Error": "本地错误",
    "Open Download Folder": "打开下载文件夹",
    "Paused": "已暂停",
    "Pending shutdown": "等待关机/退出",
    "Place": "排队位次",
    "Progress": "进度",
    "Queued": "排队中",
    "Requesting": "正在请求",
    "Size": "大小",
    "Status": "状态",
    "Too many files": "文件数量过多",
    "Too many megabytes": "传输容量超限",
    "Transfers": "传输",
    "Upload Slots": "上传通道数",
    "Uploading": "正在上传",
    "Uploads": "上传",
    "User": "用户名",
    "Waiting for Offset": "等待断点续传位置"
  },
  "TypeNavigatorDialog": {
    "Type Navigator": "类型导航器"
  },
  "UploadForm": {
    "Attributes": "属性",
    "Expand Level": "展开层级",
    "Expand Level [%1]": "展开层级 [%1]",
    "File": "文件",
    "Filter Help": "过滤器帮助",
    "Folder": "文件夹",
    "Form": "上传",
    "Size": "大小",
    "Upload File(s)": "上传文件",
    "Upload Folder": "上传文件夹"
  },
  "UploadMenuOptions": {
    "Open File": "打开文件",
    "Open Folder": "打开所在文件夹",
    "Remove upload": "移除上传",
    "Remove uploads": "移除选中的上传"
  },
  "UserGroupConfigDialog": {
    "Accept uploads from users in this group": "接受此分组中用户的上传请求",
    "Are you sure you want to delete this user group?": "确定要删除此用户分组吗？",
    "Configure User Groups": "配置用户分组",
    "Defines the download priority of users belonging to this group. Users who belong to more than one group will be prioritized by their highest-ranked group.\n\nA priority of 0 will not affect the order of downloads by users of this group relative to other downloads. A priority of 1 or more will order downloads by users of this group ahead of all other downloads, except for ones with a higher priority.": "定义属于该分组用户的下载优先级。属于多个分组的用户将按最高优先级分组计算。\n\n优先级为 0 时不影响该组用户相对于其他下载的顺序。优先级为 1 或更高将使该组用户的下载排在其他下载之前（更高优先级的除外）。",
    "Delete Group": "删除分组",
    "Delete group?": "删除分组？",
    "Download Priority": "下载优先级"
  },
  "UserGroupsDialog": {
    "Create New Group": "创建新分组",
    "Dialog": "用户分组",
    "User Groups for": "所属分组："
  },
  "UserInfoForm": {
    "A connection could not be successfully formed to the user.": "无法成功连接到该用户。",
    "Form": "用户信息",
    "Free to upload?": "允许自由上传？",
    "No": "否",
    "No user info.": "暂无用户信息。",
    "Queued uploads": "排队中的上传",
    "Requesting...": "正在获取...",
    "Upload slots": "上传通道",
    "Yes": "是"
  },
  "UserListForm": {
    "Add User": "添加用户",
    "Configure User Groups": "配置用户分组",
    "Files": "文件数",
    "Form": "好友列表",
    "Groups": "分组",
    "Ignored": "已拉黑/忽略",
    "K/s": "速度 (KB/s)",
    "Message Users": "群发消息",
    "Note": "备注",
    "Online Alerts": "上线提醒",
    "Unshared": "屏蔽共享",
    "User": "用户名",
    "User Info": "用户信息",
    "User List": "好友列表"
  },
  "UserMenuOptions": {
    "Add user note": "添加用户备注",
    "Add user to list": "添加到好友列表",
    "Alert when user goes online": "当该用户上线时提醒",
    "Browse user's files": "浏览用户共享文件",
    "Edit user note": "编辑用户备注",
    "Get User Info": "获取用户信息",
    "Gift Privileges": "赠送特权",
    "Give User Membership": "邀请加入房间",
    "Ignore user": "忽略/拉黑用户",
    "Make User Operator": "设为房间管理员",
    "Message user": "向用户发送私聊",
    "Private Rooms": "私密房间",
    "Re-share files with user": "重新与该用户共享文件",
    "Remove User's Membership": "移出房间",
    "Remove User's Operator Status": "取消管理员权限",
    "Remove online status alert": "移除上线提醒",
    "Remove user from list": "从好友列表中移除",
    "See User Log": "查看用户日志",
    "Set user's groups": "设置用户分组",
    "Unignore user": "取消忽略",
    "Unshare files from user": "对该用户取消共享",
    "Upload to user": "主动上传文件给用户"
  },
  "UserNoteDialog": {
    "Clear": "清空",
    "Dialog": "用户备注",
    "Save": "保存"
  },
  "MainWindow": {
    "%1 files added.": "已添加 %1 个文件。",
    "%1 files removed.": "已移除 %1 个文件。",
    "&Connect": "连接(&C)",
    "&Data": "数据(&D)",
    "&Disconnect": "断开连接(&D)",
    "Accept uploads from all user list users": "接受所有好友列表用户的上传",
    "Accessible to": "访问权限：",
    "Activity based": "按活跃度",
    "Add User": "添加用户",
    "Are you sure you want to reset your client's color settings?": "确定要重置客户端的颜色外观设置吗？",
    "Auto-expand newly browsed shares": "自动展开新浏览的用户共享目录",
    "Automatically disable listening ports after": "在此失败尝试次数后自动关闭监听端口：",
    "Automatically toggle away mode when idle": "空闲时自动切换为离开模式",
    "Browse": "浏览",
    "Browse User's Files": "浏览用户共享文件",
    "Browsed Share:": "浏览用户共享：",
    "Button Background": "按钮背景色",
    "Button Text": "按钮文字颜色",
    "Cannot change username while online": "在线时无法更改用户名",
    "Change Listening Port": "更改监听端口",
    "Change Password": "修改密码",
    "Chat": "聊天",
    "Chat - Own Messages": "聊天 - 自己的消息",
    "Chat - Statuses": "聊天 - 状态消息",
    "Chat - Timestamps": "聊天 - 时间戳",
    "Chat - Usernames": "聊天 - 用户名",
    "Chat Filter Words": "聊天过滤词",
    "Chat Log": "聊天记录",
    "Chat timestamps:": "聊天时间戳：",
    "Check Ports": "检查端口",
    "Clear": "清除",
    "Clear Log": "清除日志",
    "Clear Message List": "清除消息列表",
    "Clear Search History": "清除搜索历史",
    "Client data could not be successfully imported.": "未能成功导入客户端配置数据。",
    "Client data export failed": "客户端数据导出失败",
    "Client data exported": "客户端数据已成功导出",
    "Client data successfully imported!": "客户端数据已成功导入！",
    "Code Page to use to translate non-Unicode characters ": "用于转换非 Unicode 字符的代码页：",
    "Connect": "连接",
    "Connecting...": "正在连接...",
    "Data import failed": "数据导入失败",
    "Data successfully imported": "数据导入成功",
    "Default Colors": "恢复默认颜色",
    "Default Font": "恢复默认字体",
    "Default Sound:": "默认提示音：",
    "Diagnostics": "诊断调试",
    "Disconnect": "断开连接",
    "Don't create subfolders for single downloads": "单个文件下载不创建子文件夹",
    "Don't create username folders": "不创建以用户名命名的文件夹",
    "Don't put downloads in Downloading and Complete folders": "不将下载分为 Downloading 和 Complete 文件夹",
    "Download Alert:": "下载完成提醒：",
    "Download Folder": "下载主文件夹",
    "Download folders on double-click": "双击文件夹直接开始下载",
    "Edit": "编辑",
    "Enable listening ports": "启用监听端口",
    "Enable user-level logging (only for special debugging purposes)": "启用用户级别日志记录（仅供特殊排错调试使用）",
    "Error loading configuration data": "加载配置数据时出错",
    "Everyone": "所有人",
    "Export Client Configuration Data": "导出客户端配置数据",
    "Extras": "扩展功能",
    "File Sharing": "文件共享",
    "Filename extensions excluded from folder downloads:": "文件夹下载时排除的文件扩展名：",
    "Find User List Configuration File": "查找好友列表配置文件",
    "First open tab when starting:": "启动时默认打开的标签页：",
    "General": "常规设置",
    "Immediately upload files smaller than": "立即上传小于以下大小的文件：",
    "Import Client Configuration Data": "导入客户端配置数据",
    "Import User List from original Soulseek client": "从原版 Soulseek 客户端导入好友列表",
    "Import could not be completed successfully.": "未能成功完成导入。",
    "Importing user list from original Soulseek client": "正在从原版 Soulseek 客户端导入好友列表",
    "In the future": "在未来的时间",
    "Input Background": "输入框背景色",
    "Input Text": "输入框文字颜色",
    "Kilobytes": "KB",
    "Language Setting": "语言设置",
    "Language:": "界面语言：",
    "Limit maximum megabytes of queued uploads per user": "限制每位用户排队上传的最大容量 (MB)",
    "Limit maximum number of queued uploads per user": "限制每位用户排队上传的最大文件数",
    "Limit maximum number of search results per search": "限制单次搜索返回的最大结果数",
    "Listening port": "监听端口",
    "Log private chat": "记录私聊日志",
    "Log room chat": "记录聊天室日志",
    "Logged In Elsewhere": "账号在其他位置登录",
    "Login": "登录设置",
    "Login As": "登录为",
    "Login Failure": "登录失败",
    "Login Failure: Username is Invalid": "登录失败：用户名无效",
    "Login failed. Reported failure reason: %1. Please change your login settings in the Options tab and try reconnecting.": "登录失败。服务器返回的原因：%1。请在“选项”标签页中更改登录设置后重新连接。",
    "Login failed. The username you supplied is invalid. Please change your login settings in the Options tab and try reconnecting.": "登录失败。您提供的用户名无效。请在“选项”标签页中更改登录设置后重新连接。",
    "Many Soulseek users require that you share something before downloading from them. Would you like to share a folder now?": "许多 Soulseek 用户要求在从他们那里下载前必须共享文件。您现在要共享一个文件夹吗？",
    "Message User": "发送私聊",
    "Minimize to tray on close": "点击关闭窗口时最小化到系统托盘",
    "No One": "无 (不通知)",
    "No timestamps": "不显示时间戳",
    "Notification Sounds": "通知提示音",
    "Notify when receiving private messages from": "当收到以下用户的私聊时发出通知：",
    "Obfuscated port is %1, if you're manually forwarding\nyour ports be sure to open it as well.": "混淆端口为 %1，如果您手动进行端口映射/转发，\n请务必同时开放此端口。",
    "Obfuscated port is...": "混淆端口详情...",
    "Open Log Folder": "打开日志文件夹",
    "Open groups dialog when a user is added to the list": "当用户添加到列表时弹出分组对话框",
    "Options": "选项设置",
    "Password Changed": "密码已修改",
    "Per message (long)": "每条消息显示完整时间戳",
    "Per message (short)": "每条消息显示简短时间戳",
    "Please close and restart your Soulseek client to load configuration data from the file you selected.": "请关闭并重启 Soulseek 客户端，以从所选文件中载入配置数据。",
    "Please restart your client": "请重启客户端",
    "Private Chat:": "私聊消息提示音：",
    "Qt application style:": "Qt 应用程序界面风格：",
    "Rescan Shares": "重新扫描共享",
    "Reset Size Settings": "重置尺寸设置",
    "Reset Window and Column Size Settings": "重置窗口与列表列宽尺寸设置",
    "Reset color settings?": "确认重置颜色外观设置？",
    "Room Chat:": "聊天室消息提示音：",
    "Rooms": "聊天室",
    "Save": "保存",
    "Save client data every": "自动保存客户端数据：每",
    "Search": "搜索",
    "Select Application Colors": "自定义应用程序界面颜色",
    "Select Application Font": "选择应用程序界面字体",
    "Select File": "选择文件",
    "Select Picture": "选择头像图片",
    "Select Wave File": "选择 WAV 音效文件",
    "Select a file to load your configuration data from": "选择要从中加载配置数据的文件",
    "Select a file to write your configuration data to": "选择要将配置数据导出到的文件",
    "Send warning message to downloading users with empty shares": "向零共享的下载用户自动发送提醒消息",
    "Server port": "服务器端口",
    "Set Download Folder": "设置下载目录",
    "Set Folder Permissions": "设置文件夹访问权限",
    "Share Folder": "共享文件夹",
    "Share a folder?": "共享文件夹？",
    "Shared Files Rescanned": "共享文件已重新扫描",
    "Shared Folders": "已共享的文件夹",
    "Shared folder": "共享文件夹",
    "Show Away status in application icon": "在应用程序图标上显示离开状态",
    "Show diagnostics": "显示诊断标签页",
    "Show event buttons": "显示事件通知按钮",
    "Show files in folder dialog when downloading folders from search results": "从搜索结果下载文件夹时弹出文件选择对话框",
    "Show privately shared files when browsing user shares": "浏览用户共享时显示私密共享的文件",
    "Show privately shared search results": "显示私密共享的搜索结果",
    "Show uploads and downloads in same tab": "在同一标签页中同时显示上传和下载",
    "Size settings will be reset the next time you run the client.": "窗口和列宽尺寸设置将在下次启动客户端时恢复默认。",
    "Soulseek Client Data": "Soulseek 客户端数据",
    "SoulseekQt": "SoulseekQt",
    "SoulseekQt has been minimized to your tray. Click the tray icon to show it again, or select Quit from the tray icon menu to exit.": "SoulseekQt 已最小化到系统托盘。点击托盘图标可重新显示，或在托盘菜单中选择退出。",
    "To import your user list, your original Soulseek client must be set not to save configuration data to the registry (under Options->General), and the hotlist.cfg file must then be located on your computer. The next dialog will ask you to navigate to the exact location of the hotlist.cfg file.": "要导入好友列表，您的原版 Soulseek 客户端必须设置为不将配置保存到注册表（位于 Options->General），且 hotlist.cfg 文件需位于您的电脑中。接下来的对话框将引导您选择 hotlist.cfg 文件的具体位置。",
    "Transfers": "传输",
    "Transfers - Complete": "传输 - 已完成",
    "Transfers - Failed": "传输 - 失败",
    "Transfers - In Progress": "传输 - 进行中",
    "Transfers - Other": "传输 - 其他",
    "Transfers - Paused": "传输 - 已暂停",
    "Transfers - Queued": "传输 - 排队中",
    "UI": "用户界面",
    "Unshare Folder": "取消共享文件夹",
    "Use NAT-PMP port mapping": "使用 NAT-PMP 自动端口映射",
    "Use UPnP port mapping": "使用 UPnP 自动端口映射",
    "Use old-style search results (list instead of tree, applies to new search windows)": "使用传统搜索结果视图（列表样式代替树状目录，对新搜索窗口生效）",
    "Use old-style transfers view (list instead of tree, requires a client restart to apply)": "使用传统传输视图（列表样式代替树状目录，需重启客户端生效）",
    "User Info": "用户信息",
    "User Info:": "用户信息：",
    "User List": "好友列表",
    "User Online Alert:": "用户上线提醒音：",
    "Username": "用户名",
    "Users": "好友",
    "Wave Files": "WAV 音频文件 (*.wav)",
    "Window Background": "窗口背景色",
    "Window Text": "窗口文字颜色",
    "Wishlist Results:": "心愿单搜索匹配提醒音：",
    "You can always share additional folders by clicking the Share Folder button when viewing the Options->File Sharing tab.": "您可以随时在“选项 -> 文件共享”标签页中点击“共享文件夹”按钮来共享更多目录。",
    "You must be disconnected from the Soulseek server to change your username.": "您必须先断开与 Soulseek 服务器的连接才能修改用户名。",
    "Your Soulseek account was used to log in elsewhere.": "您的 Soulseek 账号已在其他客户端登录。",
    "Your client configuration data could not be loaded. Starting from scratch...": "无法加载客户端配置数据，将从头初始化...",
    "Your client data could not be successfully written to the file you selected.": "客户端数据未能成功写入到您选择的文件中。",
    "Your client data was successfully written to the file you selected.": "客户端数据已成功写入到您选择的文件中。",
    "Your language setting will take effect next time you run SoulseekQt.": "语言设置将在下次启动 SoulseekQt 时生效。",
    "Your password was successfully changed.": "您的密码已成功修改。",
    "[None]": "[无]",
    "connection attempts in": "次连接尝试在",
    "minutes": "分钟内",
    "seconds": "秒",
    "seconds for": "秒内进行"
  }
};

// Now process all 549 source entries
let translatedCount = 0;
let missingTranslations = [];

const resultList = sourceList.map((item, idx) => {
  const ctx = item.context;
  const src = item.sourceText;
  
  let trans = null;
  // Check HTML
  if (ctx === 'FilterHelpDialog' && src.startsWith('<!DOCTYPE HTML')) {
    trans = filterHelpHtml;
  } else if (ctx === 'InvalidPasswordDialog' && src.startsWith('<!DOCTYPE HTML')) {
    trans = invalidPwdHtml;
  } else if (ctx === 'SupportSoulseekDialog' && src.startsWith('<!DOCTYPE HTML')) {
    trans = supportHtml;
  } else if (contextTranslations[ctx] && contextTranslations[ctx][src] !== undefined) {
    trans = contextTranslations[ctx][src];
  } else if (globalDict[src] !== undefined) {
    trans = globalDict[src];
  } else {
    trans = src;
    missingTranslations.push({ idx, ctx, src });
  }
  
  translatedCount++;
  return {
    context: ctx,
    sourceText: src,
    comment: item.comment || '',
    translations: [ trans ]
  };
});

console.log(`Processed ${translatedCount} entries.`);
console.log(`Missing custom translations: ${missingTranslations.length}`);
if (missingTranslations.length > 0) {
  console.log('Sample missing:', missingTranslations);
}

// Write soulseek_zh.json
const outJsonPath = path.join(__dirname, 'soulseek_zh.json');
fs.writeFileSync(outJsonPath, JSON.stringify(resultList, null, 2), 'utf8');
console.log(`Saved Chinese translation JSON to: ${outJsonPath}`);
