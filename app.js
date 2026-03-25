const STORAGE_KEYS = {
    RECORDS: 'checkout_records',
    SETTINGS: 'checkout_settings'
};

const DEFAULT_SETTINGS = {
    workStart: '08:30',
    workEnd: '17:30'
};

let appState = {
    records: {}, 
    settings: { ...DEFAULT_SETTINGS },
    currentInterval: null
};

document.addEventListener('DOMContentLoaded', () => {
    loadData();
    initUI();
    bindEvents();
    startClock();
    updateDashboardState();
});

function loadData() {
    const recordsObj = localStorage.getItem(STORAGE_KEYS.RECORDS);
    if (recordsObj) appState.records = JSON.parse(recordsObj);
    
    const settingsObj = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (settingsObj) appState.settings = { ...appState.settings, ...JSON.parse(settingsObj) };
}

function saveData() {
    localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(appState.records));
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(appState.settings));
}

function handleMainButtonPress() {
    const now = new Date();
    const dateKey = getFormattedDateKey(now);
    const ts = now.getTime();
    
    if (!appState.records[dateKey]) {
        appState.records[dateKey] = { checkIn: ts, checkOut: null };
        showToast('打卡成功，祝您工作顺利！');
    } else if (!appState.records[dateKey].checkIn && !appState.records[dateKey].checkOut) {
        appState.records[dateKey].checkIn = ts;
        showToast('打卡成功，祝您工作顺利！');
    } else {
        appState.records[dateKey].checkOut = ts;
        const overtime = calculateDailyOvertime(appState.records[dateKey]);
        if (overtime > 0) {
            showToast(`下班打卡成功！今日赚取 ${overtime.toFixed(1)}H 加班时长`);
        } else {
            showToast('下班打卡成功，早点休息吧！');
        }
    }
    
    saveData();
    updateDashboardState();
    renderStatistics();
}

function startClock() {
    const timeElem = document.getElementById('currentTime');
    const dateElem = document.getElementById('currentDate');
    
    const tick = () => {
        const now = new Date();
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        timeElem.innerText = `${hours}:${minutes}`;
        
        const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
        dateElem.innerText = `${now.getFullYear()}年${now.getMonth()+1}月${now.getDate()}日 ${weekdays[now.getDay()]}`;
        
        // Dynamically update the duration every minute if checked in but not checked out
        const dateKey = getFormattedDateKey(now);
        const todayRecord = appState.records[dateKey];
        if (todayRecord && !todayRecord.checkOut && todayRecord.checkIn) {
             const durationStr = getDurationStringObj(todayRecord.checkIn, now.getTime());
             document.getElementById('todayDuration').innerText = `${durationStr.h}时${durationStr.m}分`;
        }
    };
    
    tick();
    appState.currentInterval = setInterval(tick, 1000);
}

function updateDashboardState() {
    const dateKey = getFormattedDateKey(new Date());
    const todayRecord = appState.records[dateKey];
    
    const mainBtn = document.getElementById('mainCheckBtn');
    const btnText = mainBtn.querySelector('.btn-text');
    const btnIcon = mainBtn.querySelector('i');
    const pulseRing = document.querySelector('.pulse-ring');
    const statusText = document.getElementById('statusText');
    const todayCheckInElem = document.getElementById('todayCheckInTime');
    const todayDurationElem = document.getElementById('todayDuration');
    
    if (!todayRecord) {
        mainBtn.className = 'glass-btn primary-btn btn-check-in';
        pulseRing.className = 'pulse-ring';
        btnText.innerText = '上班打卡';
        btnIcon.className = 'fa-solid fa-fingerprint';
        statusText.innerText = '当前未打卡，准备开始新的一天吧！';
        
        todayCheckInElem.innerText = '--:--';
        todayDurationElem.innerText = '0时0分';
    } else {
        mainBtn.className = 'glass-btn secondary-btn btn-check-out';
        pulseRing.className = 'pulse-ring pulse-secondary';
        btnText.innerText = '下班打卡';
        btnIcon.className = 'fa-solid fa-person-walking-arrow-right';
        
        if (todayRecord.checkIn) {
            const dCheckIn = new Date(todayRecord.checkIn);
            const inStr = `${String(dCheckIn.getHours()).padStart(2,'0')}:${String(dCheckIn.getMinutes()).padStart(2,'0')}`;
            todayCheckInElem.innerText = inStr;
        } else {
            todayCheckInElem.innerText = '未打卡';
        }
        
        if (todayRecord.checkOut) {
            statusText.innerText = '您今天已经打过下班卡了。再次点击将刷新下班时间。';
            const durationStr = todayRecord.checkIn ? getDurationStringObj(todayRecord.checkIn, todayRecord.checkOut) : {h:0, m:0};
            todayDurationElem.innerText = `${durationStr.h}时${durationStr.m}分`;
        } else {
            statusText.innerText = '工作中... 记得下班时点击打卡！';
            const durationStr = todayRecord.checkIn ? getDurationStringObj(todayRecord.checkIn, new Date().getTime()) : {h:0, m:0};
            todayDurationElem.innerText = `${durationStr.h}时${durationStr.m}分`;
        }
    }
}

function getFormattedDateKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function parseTimeToDecimal(timeStr) {
    const parts = timeStr.split(':');
    return parseInt(parts[0]) + (parseInt(parts[1]) / 60);
}

function isWorkDay(dateStr) {
    const d = new Date(dateStr);
    const day = d.getDay();
    return day !== 0 && day !== 6; 
}

function calculateDailyOvertime(recordKeyOrObj) {
    if (!recordKeyOrObj || !recordKeyOrObj.checkOut || !recordKeyOrObj.checkIn) return 0;
    
    const startObj = new Date(recordKeyOrObj.checkIn);
    const endObj = new Date(recordKeyOrObj.checkOut);
    
    const standardStart = parseTimeToDecimal(appState.settings.workStart);
    const standardEnd = parseTimeToDecimal(appState.settings.workEnd);
    
    const isWd = isWorkDay(getFormattedDateKey(startObj));
    const duration = (endObj.getTime() - startObj.getTime()) / (1000 * 60 * 60);
    
    if (!isWd) {
        return duration;
    } else {
        const standardHours = Math.max(0, standardEnd - standardStart);
        let overtime = duration - standardHours;
        return Math.max(0, overtime); 
    }
}

function getDurationStringObj(startTs, endTs) {
    const diff = endTs - startTs;
    const h = Math.floor(diff / (1000 * 60 * 60));
    const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    return { h, m };
}

function renderStatistics() {
    const historyList = document.getElementById('historyList');
    const monthlyOvertimeElem = document.getElementById('monthlyOvertime');
    const monthlyDaysElem = document.getElementById('monthlyCheckInDays');
    
    const sortedKeys = Object.keys(appState.records).sort((a, b) => new Date(b) - new Date(a));
    
    const now = new Date();
    const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    document.getElementById('currentMonthBadge').innerText = `${now.getMonth() + 1}月`;
    
    let totalOvertimeHours = 0;
    let daysCount = 0;
    
    historyList.innerHTML = '';
    
    sortedKeys.forEach(key => {
        if (key.startsWith(currentMonthPrefix)) {
            daysCount++;
            const rec = appState.records[key];
            const overtime = calculateDailyOvertime(rec);
            totalOvertimeHours += overtime;
            
            const dateObj = new Date(key);
            const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
            
            const inTimeStr = rec.checkIn ? new Date(rec.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '未打卡';
            const outTimeStr = rec.checkOut ? new Date(rec.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '未打卡';
            
            let tagHtml = overtime > 0 
                ? `<span class="overtime-tag">+${overtime.toFixed(1)}h</span>`
                : `<span class="overtime-none">无加班</span>`;
            
            if (!rec.checkOut || !rec.checkIn) {
                 tagHtml = `<span class="overtime-none text-muted" style="color:#d1d5db;">等待中</span>`;
            }

            const isWeekend = (dateObj.getDay() === 0 || dateObj.getDay() === 6);
            let weekendStyle = isWeekend ? 'style="color: var(--secondary);"' : '';

            const itemHtml = `
                <div class="glass-card list-item">
                    <div class="date-col">
                        <span class="day">${dateObj.getDate()}</span>
                        <span class="weekday" ${weekendStyle}>${weekdays[dateObj.getDay()]}</span>
                    </div>
                    <div class="time-col">
                        <span><i class="fa-solid fa-arrow-right-to-bracket text-blue"></i> ${inTimeStr}</span>
                        <span><i class="fa-solid fa-arrow-right-from-bracket text-orange"></i> ${outTimeStr}</span>
                    </div>
                    <div class="result-col">
                        ${tagHtml}
                    </div>
                </div>
            `;
            historyList.insertAdjacentHTML('beforeend', itemHtml);
        }
    });

    if (daysCount === 0) {
        historyList.innerHTML = '<div class="empty-state">本月暂无打卡记录</div>';
    }

    monthlyOvertimeElem.innerHTML = `${totalOvertimeHours.toFixed(1)} <span class="unit">小时</span>`;
    monthlyDaysElem.innerText = daysCount;
}

function initUI() {
    document.getElementById('settingWorkStart').value = appState.settings.workStart;
    document.getElementById('settingWorkEnd').value = appState.settings.workEnd;
    document.getElementById('manualDate').value = getFormattedDateKey(new Date());
    renderStatistics();
}

function bindEvents() {
    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
            const targetBtn = e.target.closest('.nav-btn');
            targetBtn.classList.add('active');
            
            const target = targetBtn.dataset.target;
            
            document.querySelectorAll('.screen').forEach(sec => {
                if (sec.id === target) {
                    sec.classList.remove('hidden-screen');
                    sec.classList.add('active-screen');
                } else {
                    sec.classList.remove('active-screen');
                    sec.classList.add('hidden-screen');
                }
            });
            
            if(target === 'statistics' || target === 'dashboard') {
                renderStatistics();
                updateDashboardState();
            }
        });
    });

    document.getElementById('mainCheckBtn').addEventListener('click', handleMainButtonPress);

    document.getElementById('settingWorkStart').addEventListener('change', (e) => {
        appState.settings.workStart = e.target.value;
        saveData();
        renderStatistics();
    });
    
    document.getElementById('settingWorkEnd').addEventListener('change', (e) => {
        appState.settings.workEnd = e.target.value;
        saveData();
        renderStatistics();
    });

    document.getElementById('btnClearData').addEventListener('click', () => {
        if(confirm('这将会清除您所有保存在本设备上的打卡数据，并无法恢复。确认清除吗？')) {
            localStorage.removeItem(STORAGE_KEYS.RECORDS);
            appState.records = {};
            saveData();
            updateDashboardState();
            renderStatistics();
            showToast('数据已全部清空');
        }
    });

    document.getElementById('manualType').addEventListener('change', (e) => {
        if (e.target.value === 'in') {
            document.getElementById('manualTime').value = appState.settings.workStart;
        } else {
            document.getElementById('manualTime').value = appState.settings.workEnd;
        }
    });

    document.getElementById('btnManualSubmit').addEventListener('click', () => {
        const type = document.getElementById('manualType').value;
        const dateVal = document.getElementById('manualDate').value;
        const timeVal = document.getElementById('manualTime').value;
        
        if (!dateVal || !timeVal) {
            showToast('请选择日期和时间');
            return;
        }
        
        const [year, month, day] = dateVal.split('-');
        const [hour, minute] = timeVal.split(':');
        const targetDate = new Date(year, month - 1, day, hour, minute);
        const dateKey = getFormattedDateKey(targetDate);
        const targetTs = targetDate.getTime();
        
        if (!appState.records[dateKey]) {
            appState.records[dateKey] = { checkIn: null, checkOut: null };
        }
        
        if (type === 'in') {
            appState.records[dateKey].checkIn = targetTs;
            if (appState.records[dateKey].checkOut && appState.records[dateKey].checkOut < targetTs) {
                appState.records[dateKey].checkOut = null;
                showToast('已清除早于上班时间的下班打卡');
            }
        } else {
            if (appState.records[dateKey].checkIn && targetTs < appState.records[dateKey].checkIn) {
                showToast('下班时间不能早于上班时间！');
                return;
            }
            appState.records[dateKey].checkOut = targetTs;
        }
        
        saveData();
        updateDashboardState();
        renderStatistics();
        showToast(`成功保存 ${dateKey} 的${type === 'in' ? '上班' : '下班'}打卡记录`);
    });
}

function showToast(msg) {
    const toastElem = document.getElementById('toast');
    toastElem.innerText = msg;
    toastElem.classList.add('show');
    
    setTimeout(() => {
        toastElem.classList.remove('show');
    }, 3000);
}

// Register Service Worker for PWA
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js')
            .then(reg => console.log('Service Worker Registered!', reg.scope))
            .catch(err => console.log('Service Worker Registration Failed!', err));
    });
}
