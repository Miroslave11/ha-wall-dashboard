package io.github.miroslave11.hadashboard;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

/** Pravidelná kontrola aktualizací na pozadí (jen přes Wi-Fi nebo jinou neúčtovanou síť). */
public class UpdateJob extends JobService {

    private static final int JOB_ID = 1;

    static void schedule(Context c) {
        JobScheduler scheduler = c.getSystemService(JobScheduler.class);
        if (scheduler.getPendingJob(JOB_ID) != null) return;
        scheduler.schedule(
            new JobInfo.Builder(JOB_ID, new ComponentName(c, UpdateJob.class))
                .setPeriodic(Updater.CHECK_MS)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_UNMETERED)
                .setPersisted(true)
                .build()
        );
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        Context c = getApplicationContext();
        new Thread(() -> {
            Updater.checkAndDownload(c);
            Updater.installIfPossible(c);
            jobFinished(params, false);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return false; // nedokončené stažení se zopakuje při další kontrole
    }
}
