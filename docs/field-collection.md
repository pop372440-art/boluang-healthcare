# Field collection navigation

The Healthcare sidebar contains “เก็บข้อมูลภาคสนาม” below village statistics. It opens the separate municipal Apps Script capture application in a new tab with noopener/noreferrer, without forwarding dashboard tokens, patient records or credentials.

The link starts hidden. The authenticated server session returns canCollectFieldData for an email-confirmed account with trusted app_metadata.healthcare_role=admin, or field_collector=true and at least one numeric field_villages entry from 1 through 13. Only trusted app_metadata grants permissions; user_metadata and the retired healthcare_field_collector flag do not. The link is hidden again on session denial.

This navigation does not grant Healthcare access to field-only accounts or create a shared login. Existing Healthcare login and village scopes remain required to use the dashboard. Officers without dashboard access should use the capture app directly. The prepared existing-project source in field-capture-existing/Code.gs authenticates every save: confirmed healthcare admins receive villages 1–13, while field staff retain assigned villages. This source must be saved and deployed in the existing Google project separately from GitHub/Vercel. Until that deployment, the previous field_collector requirement remains active. Its URL is a navigation destination, not a secret or access control.

The read-only Google Sheets bridge and its configuration remain separate. Legacy /api/photo-app and field-only dashboard login stay retired. No staff permissions, data or Google sharing settings are modified by this navigation change.

## กลุ่มเป้าหมายของข้อมูลบุคคล

ในโปรเจ็กต์ Apps Script ภาคสนามเดิม ให้เพิ่มไฟล์ HTML ชื่อ `TargetGroup` จาก `field-capture-existing/TargetGroup.html` และเพิ่มบรรทัดนี้หลังช่องเลือกหมวดหมู่ `sheetName` ใน `Index.html`:

```html
<?!= include_('TargetGroup'); ?>
```

ใน `Script.html` ตอนประกอบข้อมูลที่จะส่งไปยัง `processForm(data, token)` ให้เพิ่มฟิลด์ `targetGroup: document.getElementById('targetGroup').value` โดยใช้ข้อมูลชุดเดียวกันตอนยืนยันบันทึกจุดใหม่ (`FORCE_NEW`) จากนั้นผสานการเปลี่ยนแปลงของ `captureTargetGroup_` และ `processForm` จาก `field-capture-existing/Code.gs` และทดสอบก่อนอัปเดต deployment เดิม ควรเผยแพร่ไฟล์หน้าเว็บกับฝั่งเซิร์ฟเวอร์ในเวอร์ชันเดียวกัน เพราะการบันทึกข้อมูลบุคคลต้องส่งกลุ่มเป้าหมายที่เลือกแล้ว

ชีตเดิมจะมีหัวคอลัมน์ `กลุ่มเป้าหมาย` ต่อท้ายเมื่อบันทึกข้อมูลบุคคลครั้งแรก หากมีคอลัมน์นี้แล้วจะเขียนตามชื่อหัวตารางเดิม รายการเก่าจะไม่ถูกจัดกลุ่มย้อนหลัง ส่วนแท็บถังดับเพลิงและไฟกิ่งไม่ต้องเลือกกลุ่ม หน้าเว็บหลักอ่านคอลัมน์เดิมอยู่แล้ว และนำค่ากลุ่มทั่วไปไปใช้กับตัวกรองเดิมได้ กด **แสดงทุกกลุ่ม** เพื่อรวมรายการรอตรวจสอบและข้อมูลเดิมที่ยังไม่ระบุกลุ่มในกราฟ
