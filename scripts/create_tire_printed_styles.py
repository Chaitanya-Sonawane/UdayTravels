import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

def create_all_styles():
    base_bgr = cv2.imread('public/images/uday-travels-homepage-background.png')
    H, W, _ = base_bgr.shape
    
    canvas_w = 1400
    canvas_h = 560
    
    text_canvas = Image.new('L', (canvas_w, canvas_h), 0)
    draw = ImageDraw.Draw(text_canvas)
    
    font_path = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
    font_size = 120
    font = ImageFont.truetype(font_path, font_size)
    
    line1 = "MAKE THE"
    line2 = "ROAD YOURS."
    
    bbox1 = draw.textbbox((0, 0), line1, font=font)
    bbox2 = draw.textbbox((0, 0), line2, font=font)
    
    w1 = bbox1[2] - bbox1[0]
    w2 = bbox2[2] - bbox2[0]
    
    x1 = (canvas_w - w1) // 2
    y1 = 65
    x2 = (canvas_w - w2) // 2
    y2 = 250
    
    draw.text((x1, y1), line1, fill=255, font=font)
    draw.text((x2, y2), line2, fill=255, font=font)
    
    text_mask = np.array(text_canvas)
    
    # Tire tread texture
    tread_mask = np.zeros((canvas_h, canvas_w), dtype=np.uint8)
    block_h = 22
    gap_y = 5
    block_w = 40
    gap_x = 8
    
    y = 0
    row_idx = 0
    while y < canvas_h:
        offset_x = (row_idx % 2) * (block_w // 2)
        x = offset_x
        while x < canvas_w:
            pts = np.array([
                [x + 6, y],
                [x + block_w, y],
                [x + block_w - 6, y + block_h],
                [x, y + block_h]
            ], np.int32)
            cv2.fillPoly(tread_mask, [pts], 255)
            mid_x = x + block_w // 2
            cv2.line(tread_mask, (mid_x, y + 2), (mid_x - 3, y + block_h - 2), 0, 2)
            x += block_w + gap_x
        y += block_h + gap_y
        row_idx += 1

    # Heavy tire tread text: lugs within letters
    tread_text = cv2.bitwise_and(text_mask, tread_mask)
    # 25% core backing for legibility
    core = (text_mask.astype(np.float32) * 0.28).astype(np.uint8)
    tyre_letters = cv2.add(tread_text, core)
    
    src_pts = np.float32([[0, 0], [canvas_w, 0], [canvas_w, canvas_h], [0, canvas_h]])
    dst_pts = np.float32([[175, 635], [540, 600], [630, 845], [85, 895]])
    
    M = cv2.getPerspectiveTransform(src_pts, dst_pts)
    warped_tyre = cv2.warpPerspective(tyre_letters, M, (W, H), flags=cv2.INTER_LINEAR)
    warped_full_text = cv2.warpPerspective(text_mask, M, (W, H), flags=cv2.INTER_LINEAR)
    
    # Style A: High-Contrast Burnt Rubber Tire Skid (Deep black rubber with realistic tire tread & road wear)
    alpha_a = (warped_tyre.astype(np.float32) / 255.0) * 0.94
    comp_a = base_bgr.copy().astype(np.float32)
    rubber_black = np.array([12, 14, 14], dtype=np.float32) # BGR
    res_a = (comp_a * (1.0 - np.stack([alpha_a]*3, -1) * 0.92) + rubber_black * np.stack([alpha_a]*3, -1) * 0.92).astype(np.uint8)
    cv2.imwrite('public/images/uday-travels-tyre-printed-rubber.jpg', res_a, [cv2.IMWRITE_JPEG_QUALITY, 96])

    # Style B: Embossed Highway Road-Marking with Tire Tread Grooves
    # Letters are road-marked with realistic tire grooves cut through them
    alpha_b = (warped_tyre.astype(np.float32) / 255.0) * 0.92
    comp_b = base_bgr.copy().astype(np.float32)
    # Bright warm off-white road paint: (235, 238, 240)
    paint_white = np.array([230, 238, 242], dtype=np.float32)
    # Drop shadow in rubber black
    M_shadow = dst_pts + np.float32([[2, 4], [2, 4], [2, 4], [2, 4]])
    M_sh_mat = cv2.getPerspectiveTransform(src_pts, M_shadow)
    warped_sh = cv2.warpPerspective(warped_full_text, M_sh_mat, (W, H), flags=cv2.INTER_LINEAR)
    alpha_sh = (warped_sh.astype(np.float32) / 255.0) * 0.55
    res_b = (comp_b * (1.0 - np.stack([alpha_sh]*3, -1)) + rubber_black * np.stack([alpha_sh]*3, -1))
    res_b = (res_b * (1.0 - np.stack([alpha_b]*3, -1) * 0.90) + paint_white * np.stack([alpha_b]*3, -1) * 0.90).astype(np.uint8)
    cv2.imwrite('public/images/uday-travels-tyre-printed-white.jpg', res_b, [cv2.IMWRITE_JPEG_QUALITY, 96])

    # Style C: Signature Brand Gold (#F8B018) Tire Tread Road Print
    # Golden highway imprint with tire lugs
    comp_c = base_bgr.copy().astype(np.float32)
    gold_bgr = np.array([24, 176, 248], dtype=np.float32) # #F8B018
    res_c = (comp_c * (1.0 - np.stack([alpha_sh]*3, -1)) + rubber_black * np.stack([alpha_sh]*3, -1))
    res_c = (res_c * (1.0 - np.stack([alpha_b]*3, -1) * 0.92) + gold_bgr * np.stack([alpha_b]*3, -1) * 0.92).astype(np.uint8)
    cv2.imwrite('public/images/uday-travels-tyre-printed-gold.jpg', res_c, [cv2.IMWRITE_JPEG_QUALITY, 96])

    print("Successfully generated all 3 styles in public/images/")

if __name__ == '__main__':
    create_all_styles()
