# Prompt để dán vào AI trong WebStorm

Mỗi phase mở một cuộc trò chuyện mới. Chọn **Claude Agent**.

## 1. Kiểm tra AI đã hiểu (dán trước, chưa cho viết code)

```text
Đọc AGENTS.md, docs/SPEC.md, docs/PHASES.md và reference/prototype-v3.html. Chưa viết hay sửa file nào.
Trả lời ngắn gọn bằng tiếng Việt, mỗi câu kèm tên file bạn dựa vào:
1. Vòng khoanh trúng 10 chấm, chuỗi đang là 3: được bao nhiêu điểm, chuỗi còn mấy?
2. Khi nào người chơi thấy số chấm trong lúc đang khoanh?
3. Vòng chạm nửa đám mây nhưng tâm mây nằm ngoài: mây đó có được tính không?
4. Đếm tới 8 thì chuyện gì xảy ra, và vì sao 8, 9, 10 phải giống hệt nhau tới lúc đó?
5. Hết giờ thì người chơi làm được gì tiếp? Có chơi lại không?
6. Kể ba thứ bạn không được tự ý thêm.
7. Phase 1 được phép thay đổi gì so với bản mẫu?
Sau đó liệt kê những chỗ bạn thấy chưa rõ.
```

Đáp án để đối chiếu:

1. 300 điểm, chuỗi về 0.
2. Chỉ trong vòng thử.
3. Không. Chỉ tính khi tâm mây nằm trong vòng.
4. Khựng 0,7 giây rồi mới lộ kết quả; nếu khác nhau sớm hơn thì người xem đoán được trước và mất hồi hộp.
5. Nhập tên, rồi Next player. Không có chơi lại.
6. Ba trong số: điểm trực tuyến, tài khoản, chế độ chơi mới, vật phẩm, mây 5 chấm trở lên, nút chơi lại, màn hướng dẫn.
7. Không thay đổi gì người chơi thấy được; chỉ tổ chức lại code.

Sai câu nào thì bảo nó đọc lại đúng mục đó. Chỉ cho viết code khi cả bảy câu đều đúng.

## 2. Bắt đầu một phase (thay số phase)

```text
Làm Phase 1 trong docs/PHASES.md, chỉ phase này. Nêu kế hoạch ngắn và chờ tôi đồng ý rồi mới viết code.
Khi xong: chạy npm test, npm run typecheck, npm run build, tự chơi một lượt trong trình duyệt,
rồi báo từng kết quả, những gì chưa kiểm tra và các file đã đổi. Không commit hay push.
```

## 3. Khi AI làm lệch ý

```text
Chỗ này khác docs/SPEC.md: <mô tả>. Đọc lại mục liên quan, nói vì sao bị lệch, sửa code cho đúng SPEC
và thêm một test để lỗi này không quay lại. Không sửa SPEC và không nới test.
```
