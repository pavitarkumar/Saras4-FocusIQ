# FocusIQ • Five-minute viva demo

Before class, deploy the website. Keep the OTP and QR off the projector. Use Synthetic demo for a predictable demonstration. Only show personal phone data if you are comfortable sharing your app list.

## 0:00–0:40 | Problem and consent

“Students often know how much time they spend on their phone. They still have to decide what to change before an exam. FocusIQ connects screen time, marks estimates and practical study plans.”

Show the consent screen. Explain that the phone sends daily durations by app name and the browser takes academic inputs separately. Verify the OTP privately, show the usage consent and scan the one-time QR with the app. On the website choose Synthetic demo and Generate synthetic week.

## 0:40–1:35 | Dashboard

“This is a synthetic example week. The separate Android view receives real app totals during a live session. The dashboard refreshes every five seconds. We replace the previous snapshot so we do not count the same time twice.”

Point to the seven daily bars, activity list and Other category. YouTube could be a lecture or entertainment. If you have your phone ready, select Android and tap Start live sync or Sync now. Show the linked status and last sync time.

## 1:35–2:45 | Predictor

Open Predictor and click Reset. Read the estimate on screen. Move social media from 3 to 2 hours and study from 2 to 3 hours. Read the revised estimate and a contribution from Why this score. Click Save prediction.

“I traded one hour without changing my total day. Linear regression applies weights learned from examples. This experiment shows the model's response to a changed input. It cannot prove that my marks will improve.”

## 2:45–3:55 | Coach

Go to AI Coach. Choose a date about 30 days away and a target of 100. Generate the plan. Point to the smaller checkpoint, number of compared routines, sleep preservation, extra time and daily minutes. Then try a lower target near the current estimate.

“The planner compares small time swaps and chooses the least change that reaches the estimate. If none works, it offers a smaller goal. The engine label tells us whether Bedrock or the local planner handled the recommendation.”

## 3:55–5:00 | Engineering and limits

Point to the footer. Read the actual MAE and R². Show cloud/focusiq.py or the completed Databricks job if configured.

“FastAPI handles live snapshots. A separate batch process cleans and aggregates training data. We can run the demo locally or connect Supabase, S3, Databricks and Bedrock. The training records are synthetic. Before using the model for real students, I would test it on consented actual results from a different exam cohort.”

End live sync and disconnect the phone. Show the withdrawal control. Only confirm deletion if you intend to erase this demo workspace.

## Ten viva questions

1. **What is real time here?** The visible dashboard polls every five seconds. The phone sends snapshots about every ten seconds during a live session. Background jobs are best effort.
2. **Why linear regression?** The target is a continuous number. A weighted sum with an intercept is simple to train and explain.
3. **What is a feature and what is a label?** Attendance, previous marks and four daily time values are features. Final marks are the label. Desired marks are a planning goal.
4. **Why split the dataset?** We fit on 80% and evaluate on unseen rows from the other 20%. This helps detect poor generalization within the dataset.
5. **Explain MAE and R².** MAE averages absolute score errors in marks. R² compares squared errors with predicting the test mean. R² can be negative and is not a percentage accuracy.
6. **How do you prevent double counting?** The unique key is student, day and source. Each new cumulative snapshot replaces that day's previous one.
7. **What does Databricks do?** It reads synthetic CSV from S3, converts types, drops invalid and duplicate rows, computes leisure hours and groups results by prior marks band. It writes Parquet outputs.
8. **What makes this an agent?** Python searches routines using a prediction tool, checks the time budget and goal, then optionally asks Bedrock to choose from valid candidates and write a tip. The local planner can finish independently.
9. **How do you handle privacy?** Firebase verifies the phone number. The API checks the user ID. A two-minute QR is redeemed once in a transaction. The device can upload and disconnect but cannot read account data.
10. **Why might the predictions be wrong?** The synthetic relationships are assumptions. Exam difficulty, quality of study and other factors are missing. The same study duration may lead to different results.
