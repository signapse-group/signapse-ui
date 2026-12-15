# Personal Notes Title Behavior

Plate document là freeform. Người dùng sở hữu block đầu tiên và có thể dùng heading ở bất kỳ vị trí nào. Title của note là dữ liệu riêng. Nội dung lưu sau khi rename phải giữ title backend đã xác nhận.

OpenAPI từng mô tả `title` tối đa 255 ký tự nhưng thiếu nullable và required. Consumer giữ hợp đồng đã xác nhận với [schema](../app/lib/personal-notes/definitions.ts) và [action test](../tests/api/personal-notes-action.test.ts). Nhãn untitled thuộc giao diện. Nếu bổ sung sort theo title, xếp các note `null` cuối danh sách.
