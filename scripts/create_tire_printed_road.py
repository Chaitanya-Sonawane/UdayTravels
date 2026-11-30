import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

def generate_tire_tread_hero():
    # 1. Load base background image
    base_path = 'public/images/uday-travels-homepage-background.png'
    base_bgr = cv2.imread(base_path)
    if base_bgr is None:
        raise ValueError(f"Could not load {base_path}")
    
    H, W, _ = base_bgr.shape
    print(f"Base image shape: {W}x{H}")

    # 2. Design High-Resolution Tire Tread Typography Canvas
    canvas_w = 1400
    canvas_h = 560
    
    # Text Mask Canvas
    text_canvas = Image.new('L', (canvas_w, canvas_h), 0)
    draw = ImageDraw.Draw(text_canvas)
    
    # Use heavy bold font
    font_path = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
    font_size = 118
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
    
    # 3. Generate Realistic Tire Tread Texture (Commercial Truck / Bus Lug Pattern)
    tread_mask = np.zeros((canvas_h, canvas_w), dtype=np.uint8)
    
    block_h = 20
    gap_y = 5
    block_w = 38
    gap_x = 7
    
    y = 0
    row_idx = 0
    while y < canvas_h:
        # Alternating offset for chevron / interlocked tread pattern
        offset_x = (row_idx % 2) * (block_w // 2)
        x = offset_x
        while x < canvas_w:
            # Draw angled tire lug block
            pts = np.array([
                [x + 5, y],
                [x + block_w, y],
                [x + block_w - 5, y + block_h],
                [x, y + block_h]
            ], np.int32)
            cv2.fillPoly(tread_mask, [pts], 255)
            
            # Sipes inside block (thin groove cuts in rubber)
            mid_x = x + block_w // 2
            cv2.line(tread_mask, (mid_x, y + 2), (mid_x - 3, y + block_h - 2), 0, 1)
            
            x += block_w + gap_x
        y += block_h + gap_y
        row_idx += 1

    # 4. Combine Text with Tire Tread
    # Solid core + distinct tire tread grooves
    # In tyre-printed lettering, the rubber lugs form the letters with deep grooves between them
    tread_in_text = cv2.bitwise_and(text_mask, tread_mask)
    # Blend with 20% solid backing so small text details remain crisp and readable
    solid_subtle = (text_mask.astype(np.float32) * 0.22).astype(np.uint8)
    final_tyre_text = cv2.add(tread_in_text, solid_subtle)
    
    # Add subtle edge roughness / rubber abrasion
    noise = np.random.normal(0, 15, final_tyre_text.shape).astype(np.int16)
    noisy_text = np.clip(final_tyre_text.astype(np.int16) + (final_tyre_text > 20) * noise, 0, 255).astype(np.uint8)
    
    # 5. Perspective Transform onto Road in Front of Bus
    # Coordinates of road surface in front of bus (heading left):
    # Top-right is near the bus front bumper/wheels: ~ (520, 605)
    # Top-left is further ahead in the lane: ~ (180, 645)
    # Bottom-right is foreground road lane: ~ (620, 840)
    # Bottom-left is foreground road edge: ~ (90, 890)
    
    src_pts = np.float32([
        [0, 0],
        [canvas_w, 0],
        [canvas_w, canvas_h],
        [0, canvas_h]
    ])
    
    dst_pts = np.float32([
        [175, 640], # Top-left (down-road)
        [535, 605], # Top-right (in front of bus front wheels)
        [625, 845], # Bottom-right (foreground lane)
        [85, 895]   # Bottom-left (foreground road edge)
    ])
    
    M = cv2.getPerspectiveTransform(src_pts, dst_pts)
    warped_mask = cv2.warpPerspective(noisy_text, M, (W, H), flags=cv2.INTER_LINEAR)
    
    # Also create subtle tire rubber skid burn trail leading from the bus wheels through the text
    skid_trail = np.zeros((H, W), dtype=np.uint8)
    cv2.line(skid_trail, (540, 595), (115, 875), 180, 28)
    cv2.line(skid_trail, (575, 590), (460, 860), 180, 28)
    # Apply tread to skid trail
    warped_tread = cv2.warpPerspective(tread_mask, M, (W, H), flags=cv2.INTER_LINEAR)
    skid_tread = cv2.bitwise_and(skid_trail, warped_tread)
    skid_blur = cv2.GaussianBlur(skid_tread, (7, 7), 0)
    
    # 6. Realistic Asphalt Rubber Composite
    # Normalize alpha masks
    text_alpha = (warped_mask.astype(np.float32) / 255.0) * 0.90
    skid_alpha = (skid_blur.astype(np.float32) / 255.0) * 0.25
    total_alpha = np.clip(text_alpha + skid_alpha, 0.0, 0.92)
    
    # Rubber black tone matching real asphalt skid marks:
    # Asphalt is ~(62, 87, 88), rubber marks are dark charcoal/black ~(18, 22, 22)
    rubber_color = np.zeros_like(base_bgr, dtype=np.float32)
    rubber_color[:, :, 0] = 16  # B
    rubber_color[:, :, 1] = 20  # G
    rubber_color[:, :, 2] = 20  # R
    
    # Multiply / Alpha blend with asphalt road texture so road pebbles/grain show through
    alpha_3 = np.stack([total_alpha]*3, axis=-1)
    composite = (base_bgr.astype(np.float32) * (1.0 - alpha_3 * 0.88) + rubber_color * (alpha_3 * 0.88)).astype(np.uint8)
    
    # Save output image
    out_path = 'public/images/uday-travels-tyre-printed-bg.png'
    cv2.imwrite(out_path, composite)
    print(f"Generated tyre-printed hero background saved to {out_path}")

    # Also save a JPG version
    out_jpg = 'public/images/uday-travels-tyre-printed-bg.jpg'
    cv2.imwrite(out_jpg, composite, [cv2.IMWRITE_JPEG_QUALITY, 96])
    print(f"JPEG version saved to {out_jpg}")

if __name__ == '__main__':
    generate_tire_tread_hero()
