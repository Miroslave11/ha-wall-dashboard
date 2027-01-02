package io.github.miroslave11.hadashboard;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

/** Pravidelné obnovení hodnot ve widgetech (častěji než po 15 minutách to Android nedovolí). */
public class WidgetJob extends JobService {

    private static final int JOB_ID = 2;
    private static final long PERIOD_MS = 15 * 60 * 1000L;

    static void schedule(Context c) {
        JobScheduler scheduler = c.getSystemService(JobScheduler.class);
        if (scheduler.getPendingJob(JOB_ID) != null) return;
        scheduler.schedule(
            new JobInfo.Builder(JOB_ID, new ComponentName(c, WidgetJob.class))
                .setPeriodic(PERIOD_MS)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPersisted(true)
                .build()
        );
    }

    static void cancel(Context c) {
        c.getSystemService(JobScheduler.class).cancel(JOB_ID);
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        Context c = getApplicationContext();
        new Thread(() -> {
            WidgetSync.refresh(c, false);
            jobFinished(params, false);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return false; // hodnoty se načtou při dalším spuštění
    }
}
