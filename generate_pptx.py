"""
generate_pptx.py — Generates CareerAI for CompanyXYZ presentation as a .pptx file.
Run from the project root:
    python generate_pptx.py
Output: CareerAI_CompanyXYZ_Presentation.pptx
"""

from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.dml import MSO_THEME_COLOR
import copy

# ── Colour palette ───────────────────────────────────────────────────────────
WHITE       = RGBColor(0xFF, 0xFF, 0xFF)
SLATE_50    = RGBColor(0xF8, 0xFA, 0xFC)
SLATE_100   = RGBColor(0xF1, 0xF5, 0xF9)
SLATE_200   = RGBColor(0xE2, 0xE8, 0xF0)
SLATE_400   = RGBColor(0x94, 0xA3, 0xB8)
SLATE_500   = RGBColor(0x64, 0x74, 0x8B)
SLATE_600   = RGBColor(0x47, 0x55, 0x69)
SLATE_700   = RGBColor(0x33, 0x41, 0x55)
SLATE_900   = RGBColor(0x0F, 0x17, 0x2A)
BLUE_600    = RGBColor(0x25, 0x63, 0xEB)
BLUE_700    = RGBColor(0x1D, 0x4E, 0xD8)
BLUE_50     = RGBColor(0xEF, 0xF6, 0xFF)
BLUE_100    = RGBColor(0xDB, 0xEA, 0xFE)
GREEN_600   = RGBColor(0x16, 0xA3, 0x4A)
GREEN_100   = RGBColor(0xDC, 0xFC, 0xE7)
AMBER_600   = RGBColor(0xD9, 0x77, 0x06)
AMBER_100   = RGBColor(0xFE, 0xF9, 0xC3)
RED_500     = RGBColor(0xEF, 0x44, 0x44)
RED_100     = RGBColor(0xFE, 0xE2, 0xE2)
DARK_BG     = RGBColor(0x0D, 0x11, 0x17)
PURPLE_100  = RGBColor(0xF5, 0xF3, 0xFF)
PURPLE_600  = RGBColor(0x7C, 0x3A, 0xED)

# ── Slide dimensions (widescreen 16:9) ───────────────────────────────────────
SLIDE_W = Inches(13.33)
SLIDE_H = Inches(7.5)

prs = Presentation()
prs.slide_width  = SLIDE_W
prs.slide_height = SLIDE_H

blank_layout = prs.slide_layouts[6]  # completely blank


# ════════════════════════════════════════════════════════════════════════════
# Helper utilities
# ════════════════════════════════════════════════════════════════════════════

def add_rect(slide, left, top, width, height, fill_color=None, line_color=None, line_width_pt=0.75):
    from pptx.util import Pt
    shape = slide.shapes.add_shape(
        1,  # MSO_SHAPE_TYPE.RECTANGLE
        left, top, width, height
    )
    shape.line.width = Pt(line_width_pt) if line_color else Pt(0)
    if line_color:
        shape.line.color.rgb = line_color
    else:
        shape.line.fill.background()
    if fill_color:
        shape.fill.solid()
        shape.fill.fore_color.rgb = fill_color
    else:
        shape.fill.background()
    return shape


def add_textbox(slide, left, top, width, height, text, font_size=11, bold=False,
                color=SLATE_700, align=PP_ALIGN.LEFT, wrap=True, font_name="Calibri"):
    txBox = slide.shapes.add_textbox(left, top, width, height)
    tf = txBox.text_frame
    tf.word_wrap = wrap
    p = tf.paragraphs[0]
    p.alignment = align
    run = p.add_run()
    run.text = text
    run.font.size = Pt(font_size)
    run.font.bold = bold
    run.font.color.rgb = color
    run.font.name = font_name
    return txBox


def add_label(slide, left, top, width, text, color=BLUE_600, size=8):
    """Small ALL-CAPS label above section titles."""
    tb = slide.shapes.add_textbox(left, top, width, Inches(0.22))
    tf = tb.text_frame
    p = tf.paragraphs[0]
    run = p.add_run()
    run.text = text.upper()
    run.font.size = Pt(size)
    run.font.bold = True
    run.font.color.rgb = color
    run.font.name = "Calibri"
    return tb


def add_title_block(slide, label, title, subtitle, left=Inches(0.5), top=Inches(0.85)):
    """Standard slide label + title + subtitle block."""
    add_label(slide, left, top, Inches(12), label)
    add_textbox(slide, left, top + Inches(0.22), Inches(12.3), Inches(0.65),
                title, font_size=26, bold=True, color=SLATE_900)
    add_textbox(slide, left, top + Inches(0.90), Inches(9), Inches(0.42),
                subtitle, font_size=11, color=SLATE_500)


def brand_strip(slide):
    """Top brand bar."""
    bar = add_rect(slide, 0, 0, SLIDE_W, Inches(0.55), fill_color=WHITE, line_color=SLATE_200, line_width_pt=0.5)
    # Blue icon box
    add_rect(slide, Inches(0.35), Inches(0.10), Inches(0.34), Inches(0.34), fill_color=BLUE_600)
    add_textbox(slide, Inches(0.36), Inches(0.105), Inches(0.32), Inches(0.32),
                "⚡", font_size=13, color=WHITE, align=PP_ALIGN.CENTER)
    add_textbox(slide, Inches(0.75), Inches(0.13), Inches(2), Inches(0.30),
                "CareerAI", font_size=12, bold=True, color=SLATE_900)


def slide_bg(slide):
    """Dark outer background."""
    bg = add_rect(slide, 0, 0, SLIDE_W, SLIDE_H, fill_color=DARK_BG)
    # White inner card
    card = add_rect(slide, Inches(0.22), Inches(0.22), Inches(12.89), Inches(6.88),
                    fill_color=WHITE, line_color=SLATE_200)
    return card


def section_divider(slide, left, top, width, text, color=SLATE_500):
    """Thin rule with label."""
    add_textbox(slide, left, top, width, Inches(0.18), text,
                font_size=8, bold=True, color=color)
    add_rect(slide, left, top + Inches(0.19), width, Inches(0.01), fill_color=SLATE_200)


def pill(slide, left, top, text, bg=BLUE_100, fg=BLUE_700):
    """Small coloured pill/badge."""
    w = Inches(1.4)
    h = Inches(0.20)
    add_rect(slide, left, top, w, h, fill_color=bg)
    add_textbox(slide, left, top, w, h, text, font_size=7.5, bold=True,
                color=fg, align=PP_ALIGN.CENTER)


def check_item(slide, left, top, width, text, icon="✓", icon_color=GREEN_600, bg=GREEN_100, border=None):
    """Green/blue checkmark row."""
    if border is None:
        border = RGBColor(0xBB, 0xF7, 0xD0)
    add_rect(slide, left, top, width, Inches(0.27), fill_color=bg, line_color=border, line_width_pt=0.4)
    add_textbox(slide, left + Inches(0.08), top + Inches(0.04), Inches(0.2), Inches(0.20),
                icon, font_size=10, bold=True, color=icon_color)
    add_textbox(slide, left + Inches(0.30), top + Inches(0.04), width - Inches(0.35), Inches(0.20),
                text, font_size=9, color=SLATE_700)


def progress_bar(slide, left, top, width, label, value_text, fill_pct,
                 bar_color=BLUE_600, label_w=Inches(1.4)):
    """Labelled progress bar row."""
    bar_w = width - label_w - Inches(0.55)
    add_textbox(slide, left, top, label_w, Inches(0.22), label, font_size=9, color=SLATE_600)
    # track
    add_rect(slide, left + label_w, top + Inches(0.07), bar_w, Inches(0.09),
             fill_color=SLATE_200)
    # fill
    add_rect(slide, left + label_w, top + Inches(0.07),
             int(bar_w * fill_pct), Inches(0.09), fill_color=bar_color)
    add_textbox(slide, left + label_w + bar_w + Inches(0.05), top, Inches(0.48),
                Inches(0.22), value_text, font_size=8, bold=True, color=SLATE_700)


def stat_box(slide, left, top, w, h, value, label, sub=None,
             val_color=BLUE_600, bg=WHITE, border=SLATE_200):
    add_rect(slide, left, top, w, h, fill_color=bg, line_color=border, line_width_pt=0.4)
    add_textbox(slide, left, top + Inches(0.08), w, Inches(0.38),
                value, font_size=20, bold=True, color=val_color, align=PP_ALIGN.CENTER)
    add_textbox(slide, left, top + Inches(0.44), w, Inches(0.20),
                label, font_size=8, color=SLATE_500, align=PP_ALIGN.CENTER)
    if sub:
        add_textbox(slide, left, top + Inches(0.60), w, Inches(0.16),
                    sub, font_size=7.5, bold=True, color=GREEN_600, align=PP_ALIGN.CENTER)


def module_card(slide, left, top, w, h, icon, title, desc, tag_text, tag_bg, tag_fg):
    add_rect(slide, left, top, w, h, fill_color=WHITE, line_color=SLATE_200, line_width_pt=0.5)
    add_textbox(slide, left + Inches(0.08), top + Inches(0.08),
                Inches(0.28), Inches(0.28), icon, font_size=14, color=SLATE_700)
    add_textbox(slide, left + Inches(0.08), top + Inches(0.38), w - Inches(0.16), Inches(0.20),
                title, font_size=9.5, bold=True, color=SLATE_900)
    add_textbox(slide, left + Inches(0.08), top + Inches(0.58), w - Inches(0.16), Inches(0.55),
                desc, font_size=8.5, color=SLATE_500)
    # Tag
    tag_w = Inches(1.6)
    add_rect(slide, left + Inches(0.08), top + h - Inches(0.22), tag_w, Inches(0.17),
             fill_color=tag_bg)
    add_textbox(slide, left + Inches(0.08), top + h - Inches(0.225), tag_w, Inches(0.17),
                tag_text, font_size=7, bold=True, color=tag_fg, align=PP_ALIGN.CENTER)


def arch_layer(slide, left, top, width, label, chips, bg, border, chip_bg, chip_fg, chip_border):
    h = Inches(0.52)
    add_rect(slide, left, top, width, h, fill_color=bg, line_color=border, line_width_pt=0.5)
    add_rect(slide, left, top, Inches(0.04), h, fill_color=border)
    add_textbox(slide, left + Inches(0.10), top + Inches(0.02), width - Inches(0.15),
                Inches(0.15), label.upper(), font_size=7, bold=True, color=SLATE_500)
    cx = left + Inches(0.10)
    for chip in chips:
        cw = Inches(0.12) * (len(chip) + 2)
        cw = max(cw, Inches(0.7))
        add_rect(slide, cx, top + Inches(0.19), cw, Inches(0.20),
                 fill_color=chip_bg, line_color=chip_border, line_width_pt=0.3)
        add_textbox(slide, cx, top + Inches(0.19), cw, Inches(0.20),
                    chip, font_size=7.5, bold=True, color=chip_fg, align=PP_ALIGN.CENTER)
        cx += cw + Inches(0.08)


def flow_step_box(slide, left, top, icon, label, active=False):
    """Circular step in a horizontal flow diagram."""
    r = Inches(0.30)
    from pptx.util import Pt
    from pptx.oxml.ns import qn
    import lxml.etree as etree
    # circle via rounded rectangle with 50% radius
    shape = slide.shapes.add_shape(9, left, top, r * 2, r * 2)  # 9 = oval
    shape.fill.solid()
    shape.fill.fore_color.rgb = BLUE_600 if active else WHITE
    shape.line.color.rgb = BLUE_600 if active else SLATE_200
    shape.line.width = Pt(1.2)
    # icon text
    tf = shape.text_frame
    tf.word_wrap = False
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    run = p.add_run()
    run.text = icon
    run.font.size = Pt(13)
    # label below
    add_textbox(slide, left - Inches(0.05), top + r * 2 + Inches(0.04),
                r * 2 + Inches(0.1), Inches(0.28), label,
                font_size=7.5, bold=True, color=SLATE_600, align=PP_ALIGN.CENTER)


def arrow_right(slide, left, top):
    """Small right-pointing arrow connector."""
    add_textbox(slide, left, top, Inches(0.35), Inches(0.22),
                "→", font_size=12, color=SLATE_400, align=PP_ALIGN.CENTER)


def impact_row(slide, left, top, width, icon, title, desc):
    add_textbox(slide, left, top, Inches(0.28), Inches(0.28), icon, font_size=13, color=SLATE_700)
    add_textbox(slide, left + Inches(0.34), top, width - Inches(0.38), Inches(0.20),
                title, font_size=10, bold=True, color=SLATE_900)
    add_textbox(slide, left + Inches(0.34), top + Inches(0.20), width - Inches(0.38), Inches(0.28),
                desc, font_size=8.5, color=SLATE_500)
    add_rect(slide, left, top + Inches(0.50), width, Inches(0.008), fill_color=SLATE_100)


def cost_row(slide, left, top, cols, widths, bold_col=None, bg=WHITE):
    x = left
    for i, (cell, w) in enumerate(zip(cols, widths)):
        add_rect(slide, x, top, w, Inches(0.30), fill_color=bg,
                 line_color=SLATE_100, line_width_pt=0.3)
        is_bold = (bold_col is not None and i == bold_col)
        add_textbox(slide, x + Inches(0.06), top + Inches(0.07), w - Inches(0.08), Inches(0.20),
                    cell, font_size=8.5, bold=is_bold, color=SLATE_900 if is_bold else SLATE_700)
        x += w


def future_pill_row(slide, left, top, width, icon, title, desc):
    add_rect(slide, left, top, width, Inches(0.28), fill_color=SLATE_50,
             line_color=SLATE_200, line_width_pt=0.4)
    add_textbox(slide, left + Inches(0.07), top + Inches(0.06), Inches(0.22), Inches(0.18),
                icon, font_size=11)
    add_textbox(slide, left + Inches(0.33), top + Inches(0.05), Inches(1.3), Inches(0.18),
                title, font_size=8.5, bold=True, color=SLATE_900)
    add_textbox(slide, left + Inches(1.65), top + Inches(0.05), width - Inches(1.72), Inches(0.18),
                desc, font_size=8.5, color=SLATE_600)


# ════════════════════════════════════════════════════════════════════════════
# SLIDE 1 — Problem + Vision
# ════════════════════════════════════════════════════════════════════════════

def make_slide1():
    slide = prs.slides.add_slide(blank_layout)
    slide_bg(slide)
    brand_strip(slide)

    add_title_block(
        slide,
        label="01 — Problem & Vision",
        title="Workforce readiness shouldn't be a manual process.",
        subtitle="Organizations rely on disconnected tools, spreadsheets, and manual coordination — creating visibility gaps and overhead.",
        left=Inches(0.45), top=Inches(0.65)
    )

    # ── LEFT COLUMN: Problems ────────────────────────────────────────────────
    LX = Inches(0.45)
    COL_W = Inches(5.80)
    section_divider(slide, LX, Inches(1.70), COL_W, "Today's Operational Reality")

    problems = [
        ("📋", "Manual learning tracking", "Academy and bench teams spend significant effort logging completions manually."),
        ("🔍", "Disconnected assessments", "Exam results, interview scores, and resume data live in separate systems."),
        ("⏱️", "Slow readiness evaluation", "Identifying project-ready employees requires multiple rounds of manual review."),
        ("📉", "No real-time skill visibility", "Gaps are discovered late — often only at project assignment time."),
    ]

    py = Inches(1.95)
    for icon, title, desc in problems:
        row_h = Inches(0.52)
        add_rect(slide, LX, py, COL_W, row_h, fill_color=SLATE_50,
                 line_color=SLATE_200, line_width_pt=0.4)
        add_rect(slide, LX, py, Inches(0.04), row_h, fill_color=RED_500)
        add_textbox(slide, LX + Inches(0.12), py + Inches(0.06), Inches(0.26), Inches(0.26),
                    icon, font_size=13)
        add_textbox(slide, LX + Inches(0.44), py + Inches(0.06), COL_W - Inches(0.50), Inches(0.18),
                    title, font_size=9.5, bold=True, color=SLATE_900)
        add_textbox(slide, LX + Inches(0.44), py + Inches(0.26), COL_W - Inches(0.50), Inches(0.22),
                    desc, font_size=8.5, color=SLATE_600)
        py += row_h + Inches(0.06)

    # ── Flow diagram ─────────────────────────────────────────────────────────
    section_divider(slide, LX, Inches(4.25), COL_W, "User Journey on the Platform")
    steps = [("📄", "Resume\nUpload", True), ("🧠", "AI\nAnalysis", False),
             ("📊", "Skill Gap", False), ("📚", "Learning\nPath", False),
             ("✅", "Assessment", False), ("🎯", "Readiness", True)]
    sx = LX + Inches(0.1)
    for i, (icon, label, active) in enumerate(steps):
        flow_step_box(slide, sx, Inches(4.48), icon, label, active)
        sx += Inches(0.62)
        if i < len(steps) - 1:
            arrow_right(slide, sx - Inches(0.30), Inches(4.58))

    # ── RIGHT COLUMN: Solution card ──────────────────────────────────────────
    RX = Inches(6.65)
    RW = Inches(6.25)

    add_rect(slide, RX, Inches(1.62), RW, Inches(5.22),
             fill_color=BLUE_50, line_color=BLUE_100, line_width_pt=0.7)

    # Badge
    add_rect(slide, RX + Inches(0.18), Inches(1.76), Inches(2.2), Inches(0.26), fill_color=BLUE_600)
    add_textbox(slide, RX + Inches(0.18), Inches(1.76), Inches(2.2), Inches(0.26),
                "🚀  Introducing CareerAI", font_size=9, bold=True, color=WHITE, align=PP_ALIGN.CENTER)

    add_textbox(slide, RX + Inches(0.18), Inches(2.10), RW - Inches(0.36), Inches(0.50),
                "AI-Powered Workforce Readiness & Learning Intelligence",
                font_size=16, bold=True, color=SLATE_900)

    add_textbox(slide, RX + Inches(0.18), Inches(2.68), RW - Inches(0.36), Inches(0.40),
                "A unified platform that monitors, evaluates, and guides every employee's learning journey — from resume upload to deployment readiness — automatically.",
                font_size=9, color=SLATE_600)

    add_rect(slide, RX + Inches(0.18), Inches(3.14), RW - Inches(0.36), Inches(0.01), fill_color=SLATE_200)

    points = [
        "✓  Automated skill extraction from resumes",
        "✓  AI-driven interview & assessment evaluation",
        "✓  Personalized learning paths & roadmaps",
        "✓  Real-time readiness scoring across 10 dimensions",
        "✓  Admin & manager dashboards with workforce analytics",
        "✓  Automated notifications & alert orchestration",
    ]
    py2 = Inches(3.22)
    for pt in points:
        add_textbox(slide, RX + Inches(0.18), py2, RW - Inches(0.36), Inches(0.24),
                    pt, font_size=9.5, color=SLATE_700)
        py2 += Inches(0.26)

    # Tech tags
    tags = [("React + FastAPI", BLUE_100, BLUE_700), ("MongoDB", GREEN_100, GREEN_600),
            ("Gemini LLM", AMBER_100, AMBER_600), ("Async Ready", SLATE_100, SLATE_700)]
    tx = RX + Inches(0.18)
    for txt, bg, fg in tags:
        tw = Inches(0.10) * (len(txt) + 2)
        tw = max(tw, Inches(1.1))
        add_rect(slide, tx, Inches(5.90), tw, Inches(0.22), fill_color=bg)
        add_textbox(slide, tx, Inches(5.90), tw, Inches(0.22), txt,
                    font_size=8, bold=True, color=fg, align=PP_ALIGN.CENTER)
        tx += tw + Inches(0.10)


# ════════════════════════════════════════════════════════════════════════════
# SLIDE 2 — Platform Features
# ════════════════════════════════════════════════════════════════════════════

def make_slide2():
    slide = prs.slides.add_slide(blank_layout)
    slide_bg(slide)
    brand_strip(slide)

    add_title_block(
        slide,
        label="02 — Core Modules",
        title="Nine integrated intelligence modules.",
        subtitle="Each module feeds downstream data into the readiness engine — a continuous, closed-loop workforce development system.",
        left=Inches(0.45), top=Inches(0.65)
    )

    modules = [
        ("📄", "Resume Intelligence",  "Parses PDF/DOCX resumes to extract skills, experience, and education. Benchmarks against JDs using semantic similarity and TF-IDF.",  "spaCy + sentence-transformers", BLUE_100,  BLUE_700),
        ("🎤", "AI Interviews",        "Structured mock interviews with role-specific or resume-based flows. LLM evaluates answers across clarity, depth, and communication.", "Gemini LLM Evaluation",         GREEN_100, GREEN_600),
        ("📝", "AI Assessments",       "Generates adaptive MCQ, short-answer, and essay questions from uploaded documents. Difficulty adjusts per learner history.",           "Adaptive Engine",               AMBER_100, AMBER_600),
        ("📚", "Learning Paths",       "Admins assign structured learning paths to individuals or groups. Tracks in-progress, completed, and overdue assignments.",            "Assignment Tracking",           SLATE_100, SLATE_600),
        ("🎯", "Readiness Engine",     "Composite score across 10 dimensions: resume quality (15%), interview (20%), exam (15%), roadmap completion (10%), and more.",         "10-Component Index",            AMBER_100, AMBER_600),
        ("🔔", "Notification System",  "Alert orchestration with deduplication, priority queuing, and category routing. Triggers for overdue exams, drops, and assignments.", "Dedup + Priority Queue",        SLATE_100, SLATE_600),
        ("📊", "Analytics Dashboard",  "Admin & manager views with KPI cards, readiness trends, skill heatmaps, and org intelligence from 20+ MongoDB aggregation pipelines.", "Real-time Aggregation",         GREEN_100, GREEN_600),
        ("🔍", "Skill Gap Detection",  "Cross-references employee skills against O*NET taxonomy, JD benchmarks, and project requirements. Identifies org-wide gaps.",          "O*NET + JD Benchmarks",         BLUE_100,  BLUE_700),
        ("🗺️", "AI Roadmaps",          "Auto-generates personalised skill development roadmaps using LLM recommendations. Progress tracked step-by-step.",                    "LLM-Generated Plans",           SLATE_100, SLATE_600),
    ]

    CARD_W = Inches(4.05)
    CARD_H = Inches(1.38)
    GAP_X  = Inches(0.14)
    GAP_Y  = Inches(0.12)
    START_X = Inches(0.38)
    START_Y = Inches(1.68)

    for idx, (icon, title, desc, tag, tag_bg, tag_fg) in enumerate(modules):
        col = idx % 3
        row = idx // 3
        lx = START_X + col * (CARD_W + GAP_X)
        ly = START_Y + row * (CARD_H + GAP_Y)
        module_card(slide, lx, ly, CARD_W, CARD_H, icon, title, desc, tag, tag_bg, tag_fg)

    # Stat strip at bottom
    stats = [("9",   "Integrated Modules", None),
             ("60+", "API Endpoints",       None),
             ("30",  "Frontend Pages",      None),
             ("3",   "User Roles",          "Admin · Manager · Candidate")]
    sw = Inches(3.10)
    sx = Inches(0.38)
    sy = Inches(6.58)
    for val, lbl, sub in stats:
        stat_box(slide, sx, sy, sw, Inches(0.72), val, lbl, sub)
        sx += sw + Inches(0.16)


# ════════════════════════════════════════════════════════════════════════════
# SLIDE 3 — Architecture + Data Flow
# ════════════════════════════════════════════════════════════════════════════

def make_slide3():
    slide = prs.slides.add_slide(blank_layout)
    slide_bg(slide)
    brand_strip(slide)

    add_title_block(
        slide,
        label="03 — Architecture & Data Flow",
        title="Modular, async-ready architecture.",
        subtitle="Clear separation of concerns — presentation, API, AI, task queue, and data layers are independently maintainable.",
        left=Inches(0.45), top=Inches(0.65)
    )

    # ── LEFT: Layers ─────────────────────────────────────────────────────────
    LX = Inches(0.40)
    LW = Inches(5.80)
    section_divider(slide, LX, Inches(1.68), LW, "System Layers")

    layers = [
        ("Presentation Layer",   ["React 18", "Vite", "Recharts", "React Router", "Axios"],
         BLUE_50,    BLUE_100,   BLUE_50,    BLUE_700,   BLUE_100),
        ("API Layer (Backend)",  ["FastAPI", "Uvicorn (ASGI)", "JWT Auth", "Pydantic", "CORS"],
         GREEN_100,  GREEN_600,  GREEN_100,  GREEN_600,  RGBColor(0xBB,0xF7,0xD0)),
        ("AI Processing Layer",  ["Gemini 1.5 Flash", "OpenRouter/Llama", "sentence-transformers", "spaCy"],
         AMBER_100,  AMBER_600,  AMBER_100,  AMBER_600,  RGBColor(0xFD,0xE6,0x8A)),
        ("Task Queue & Workers", ["Celery", "Redis Broker", "3-tier Priority", "Auto Retry"],
         PURPLE_100, PURPLE_600, PURPLE_100, PURPLE_600, RGBColor(0xDD,0xD6,0xFE)),
        ("Data Layer",           ["MongoDB (Primary)", "Motor (Async)", "SQLite (Sessions)", "20+ Collections"],
         RGBColor(0xEC,0xFE,0xFF), RGBColor(0x08,0x91,0xB2),
         RGBColor(0xEC,0xFE,0xFF), RGBColor(0x08,0x91,0xB2), RGBColor(0xA5,0xF3,0xFC)),
    ]

    ly = Inches(1.90)
    for i, (label, chips, bg, border, chip_bg, chip_fg, chip_border) in enumerate(layers):
        arch_layer(slide, LX, ly, LW, label, chips, bg, border, chip_bg, chip_fg, chip_border)
        if i < len(layers) - 1:
            add_textbox(slide, LX + LW / 2 - Inches(0.1), ly + Inches(0.52), Inches(0.2), Inches(0.18),
                        "↕", font_size=11, color=SLATE_400, align=PP_ALIGN.CENTER)
        ly += Inches(0.72)

    # ── RIGHT: Data flow + principles ────────────────────────────────────────
    RX = Inches(6.60)
    RW = Inches(6.30)
    section_divider(slide, RX, Inches(1.68), RW, "End-to-End Data Flow")

    flow_steps = [
        ("📄", "Resume Upload → PDF/DOCX Parsing → Text Extraction"),
        ("🧠", "LLM Analysis → Skill Extraction → O*NET Taxonomy Mapping"),
        ("🔍", "JD Benchmark Match → Gap Detection → Roadmap Generation"),
        ("🎤", "Interview Session → Real-time LLM Evaluation → Score"),
        ("📝", "Adaptive Assessment → Grading → Performance Analytics"),
        ("🎯", "10-Dimension Readiness Score → Admin Dashboard"),
    ]
    fy = Inches(1.92)
    for i, (icon, text) in enumerate(flow_steps):
        is_last = (i == len(flow_steps) - 1)
        bg = BLUE_50 if is_last else WHITE
        border = BLUE_100 if is_last else SLATE_200
        add_rect(slide, RX, fy, RW, Inches(0.28), fill_color=bg,
                 line_color=border, line_width_pt=0.4)
        add_textbox(slide, RX + Inches(0.08), fy + Inches(0.07), Inches(0.22), Inches(0.18),
                    icon, font_size=11)
        fc = BLUE_700 if is_last else SLATE_700
        fb = True if is_last else False
        add_textbox(slide, RX + Inches(0.34), fy + Inches(0.06), RW - Inches(0.42), Inches(0.18),
                    text, font_size=9, bold=fb, color=fc)
        if not is_last:
            add_textbox(slide, RX + RW / 2 - Inches(0.1), fy + Inches(0.28), Inches(0.2), Inches(0.15),
                        "↓", font_size=10, color=SLATE_400, align=PP_ALIGN.CENTER)
        fy += Inches(0.44)

    section_divider(slide, RX, Inches(4.68), RW, "Design Principles")
    principles = [
        ("⚡ Async First",      "All I/O operations are non-blocking via Motor + async handlers"),
        ("🔄 Graceful Fallback", "AI failures fall back to heuristic scoring automatically"),
        ("🗂️ Indexed Queries",  "Composite MongoDB indexes on all high-traffic collections"),
        ("🔐 RBAC",             "JWT-based role enforcement: Admin, Manager, Candidate"),
    ]
    px = RX
    pw = (RW - Inches(0.12)) / 2
    pr = [0, 0, 1, 1]
    pc = [0, 1, 0, 1]
    for i, (title, desc) in enumerate(principles):
        cx = RX + pc[i] * (pw + Inches(0.12))
        cy = Inches(4.90) + pr[i] * Inches(0.72)
        add_rect(slide, cx, cy, pw, Inches(0.62), fill_color=SLATE_50,
                 line_color=SLATE_200, line_width_pt=0.4)
        add_textbox(slide, cx + Inches(0.08), cy + Inches(0.08), pw - Inches(0.16), Inches(0.20),
                    title, font_size=9, bold=True, color=SLATE_900)
        add_textbox(slide, cx + Inches(0.08), cy + Inches(0.28), pw - Inches(0.16), Inches(0.28),
                    desc, font_size=8, color=SLATE_500)


# ════════════════════════════════════════════════════════════════════════════
# SLIDE 4 — Business Impact
# ════════════════════════════════════════════════════════════════════════════

def make_slide4():
    slide = prs.slides.add_slide(blank_layout)
    slide_bg(slide)
    brand_strip(slide)

    add_title_block(
        slide,
        label="04 — Operational Impact",
        title="Reducing coordination overhead at every stage of the talent lifecycle.",
        subtitle="CareerAI automates the repetitive monitoring, evaluation, and coordination tasks that currently consume academy and HR bandwidth.",
        left=Inches(0.45), top=Inches(0.65)
    )

    # ── LEFT: Impact rows ────────────────────────────────────────────────────
    LX = Inches(0.40)
    LW = Inches(5.85)
    section_divider(slide, LX, Inches(1.68), LW, "Automated Workflows Replace Manual Effort")

    impacts = [
        ("🎓", "Academy / L&D Team",
         "Learning path assignment, deadline tracking, completion monitoring, and overdue reminders are fully automated. Coordinators see org-wide progress in one dashboard."),
        ("🏢", "Talent Acquisition",
         "Resume screening, skill extraction, and JD-matching scores generated automatically. Recruiters receive structured readiness profiles instead of reviewing raw CVs."),
        ("📊", "Bench Monitoring",
         "The Bench Monitor dashboard shows every bench employee's readiness score, pending exams, interview performance, and learning activity in real time."),
        ("🎯", "Deployment Decision Support",
         "The 10-component readiness index gives managers an objective, data-driven signal on project readiness — reducing subjective evaluation."),
        ("🔔", "Proactive Alert Orchestration",
         "Automated alerts for missing resumes, overdue exams, readiness drops, and inactive learners — with deduplication to prevent notification fatigue."),
    ]

    iy = Inches(1.92)
    for icon, title, desc in impacts:
        impact_row(slide, LX, iy, LW, icon, title, desc)
        iy += Inches(0.60)

    # ── RIGHT: Progress bars + stat cards ────────────────────────────────────
    RX = Inches(6.60)
    RW = Inches(6.30)
    section_divider(slide, RX, Inches(1.68), RW, "Estimated Operational Benefits")

    # Card background
    add_rect(slide, RX, Inches(1.90), RW, Inches(2.20),
             fill_color=SLATE_50, line_color=SLATE_200, line_width_pt=0.5)
    add_textbox(slide, RX + Inches(0.15), Inches(1.96), RW - Inches(0.30), Inches(0.20),
                "Time Saved Per Team — estimated per cohort of 50 employees",
                font_size=9, bold=True, color=SLATE_700)

    bars = [
        ("Learning Coordination", "~4–6h/wk",   0.70),
        ("Resume Screening",      "~3–5h/rev",  0.80),
        ("Readiness Tracking",    "~2–3h/wk",   0.65),
        ("Reminder Management",   "Automated",  0.90),
        ("Status Reporting",      "~1–2h/wk",   0.85),
    ]
    by = Inches(2.20)
    for lbl, val, pct in bars:
        progress_bar(slide, RX + Inches(0.15), by, RW - Inches(0.30),
                     lbl, val, pct, label_w=Inches(1.55))
        by += Inches(0.30)

    add_textbox(slide, RX + Inches(0.15), by + Inches(0.04), RW - Inches(0.30), Inches(0.18),
                "* Estimates based on typical L&D workflows. Actual savings vary by team size and process maturity.",
                font_size=7.5, color=SLATE_400)

    # 4 stat cards
    stat_items = [
        ("~70%",   "Reduction in manual learning coordination",  BLUE_700,   BLUE_50,   BLUE_100),
        ("Instant","Readiness visibility vs. days of aggregation",GREEN_600,  GREEN_100, RGBColor(0xBB,0xF7,0xD0)),
        ("10x",    "More consistent vs. subjective review",       AMBER_600,  AMBER_100, RGBColor(0xFD,0xE6,0x8A)),
        ("3 Roles","Admin, Manager, Candidate",                   SLATE_700,  SLATE_50,  SLATE_200),
    ]
    sw = (RW - Inches(0.45)) / 2
    sc = [0, 1, 0, 1]
    sr = [0, 0, 1, 1]
    for i, (val, lbl, vc, bg, border) in enumerate(stat_items):
        cx = RX + sc[i] * (sw + Inches(0.15))
        cy = Inches(4.30) + sr[i] * Inches(0.88)
        stat_box(slide, cx, cy, sw, Inches(0.78), val, lbl,
                 val_color=vc, bg=bg, border=border)


# ════════════════════════════════════════════════════════════════════════════
# SLIDE 5 — Scalability + Production Potential
# ════════════════════════════════════════════════════════════════════════════

def make_slide5():
    slide = prs.slides.add_slide(blank_layout)
    slide_bg(slide)
    brand_strip(slide)

    add_title_block(
        slide,
        label="05 — Production & Scale",
        title="A solid foundation with a clear path to production scale.",
        subtitle="The platform is architecturally prepared for scale. The improvements below are the natural production hardening roadmap.",
        left=Inches(0.45), top=Inches(0.65)
    )

    # ── LEFT: Current + Next steps ───────────────────────────────────────────
    LX = Inches(0.40)
    LW = Inches(5.85)
    section_divider(slide, LX, Inches(1.68), LW, "Current Production-Ready Features")

    current = [
        "Async I/O throughout — Motor + FastAPI async handlers",
        "Celery task queue with Redis broker and retry logic",
        "AI response caching — prevents duplicate LLM calls",
        "Composite MongoDB indexes — optimized query paths",
        "Modular 12-service API structure — independently scalable",
        "Multi-provider AI gateway with fallback (Gemini → OpenRouter)",
        "docker-compose.yml — containerized deployment ready",
    ]
    cy = Inches(1.92)
    for item in current:
        check_item(slide, LX, cy, LW, item)
        cy += Inches(0.32)

    section_divider(slide, LX, cy + Inches(0.08), LW, "Production Hardening (Next Steps)")
    next_steps = [
        "API Gateway — rate limiting, auth routing, traffic shaping",
        "Redis Read Cache — hot dashboard queries and AI results",
        "MongoDB Atlas — managed cluster with auto-scaling shards",
        "Kubernetes / ECS — horizontal pod autoscaling per service",
        "Dedicated Celery Workers — GPU-backed queues for AI evaluation",
    ]
    ny = cy + Inches(0.32)
    for item in next_steps:
        check_item(slide, LX, ny, LW, item, icon="→", icon_color=BLUE_600,
                   bg=BLUE_50, border=BLUE_100)
        ny += Inches(0.32)

    # ── RIGHT: Scale tiers + Docker note ─────────────────────────────────────
    RX = Inches(6.60)
    RW = Inches(6.30)
    section_divider(slide, RX, Inches(1.68), RW, "Scale Tiers")

    tiers = [
        ("Small Team",   "Current", "50–200 employees · Single FastAPI instance · MongoDB on one node · Single Celery worker · No infrastructure changes required",
         SLATE_50, SLATE_200, "tag-green", GREEN_100, GREEN_600),
        ("Mid-Size Org", "Phase 2", "500–2,000 employees · Load-balanced FastAPI pods · MongoDB replica set · Redis caching layer · Multiple Celery workers",
         BLUE_50, BLUE_100, "tag-blue", BLUE_100, BLUE_700),
        ("Enterprise",   "Phase 3", "5,000+ employees · Kubernetes orchestration · MongoDB Atlas sharding · CDN for frontend · Dedicated AI inference nodes",
         PURPLE_100, RGBColor(0xDD,0xD6,0xFE), "tag-slate", SLATE_100, SLATE_700),
    ]
    ty = Inches(1.92)
    for name, badge, desc, bg, border, _, badge_bg, badge_fg in tiers:
        h = Inches(0.90)
        add_rect(slide, RX, ty, RW, h, fill_color=bg, line_color=border, line_width_pt=0.5)
        add_textbox(slide, RX + Inches(0.14), ty + Inches(0.10), Inches(1.8), Inches(0.22),
                    name, font_size=11, bold=True, color=SLATE_900)
        # badge
        bw = Inches(0.7)
        add_rect(slide, RX + RW - bw - Inches(0.14), ty + Inches(0.10), bw, Inches(0.20),
                 fill_color=badge_bg)
        add_textbox(slide, RX + RW - bw - Inches(0.14), ty + Inches(0.10), bw, Inches(0.20),
                    badge, font_size=8, bold=True, color=badge_fg, align=PP_ALIGN.CENTER)
        add_textbox(slide, RX + Inches(0.14), ty + Inches(0.34), RW - Inches(0.28), Inches(0.48),
                    desc, font_size=8.5, color=SLATE_600)
        ty += h + Inches(0.10)

    # Docker note
    add_rect(slide, RX, ty, RW, Inches(0.70), fill_color=BLUE_50,
             line_color=BLUE_100, line_width_pt=0.5)
    add_textbox(slide, RX + Inches(0.14), ty + Inches(0.08), RW - Inches(0.28), Inches(0.20),
                "🐳  Already Containerized", font_size=10, bold=True, color=BLUE_700)
    add_textbox(slide, RX + Inches(0.14), ty + Inches(0.30), RW - Inches(0.28), Inches(0.35),
                "A docker-compose.yml is already included, defining services for the backend API, Celery worker, Redis, and MongoDB. Production deployment requires configuration, not restructuring.",
                font_size=8.5, color=SLATE_600)


# ════════════════════════════════════════════════════════════════════════════
# SLIDE 6 — AI Cost Analysis
# ════════════════════════════════════════════════════════════════════════════

def make_slide6():
    slide = prs.slides.add_slide(blank_layout)
    slide_bg(slide)
    brand_strip(slide)

    add_title_block(
        slide,
        label="06 — AI & Infrastructure Cost Estimates",
        title="Predictable, optimizable AI operating costs.",
        subtitle="LLM usage is event-driven and bounded — costs scale with actual usage, not headcount. Caching and batching reduce per-operation costs significantly.",
        left=Inches(0.45), top=Inches(0.65)
    )

    # ── LEFT: Tables ─────────────────────────────────────────────────────────
    LX = Inches(0.40)
    LW = Inches(6.10)
    section_divider(slide, LX, Inches(1.68), LW, "Estimated Monthly Cost by Org Size")

    # Header row
    col_ws = [Inches(1.45), Inches(1.10), Inches(0.85), Inches(0.85), Inches(1.30)]
    cost_row(slide, LX, Inches(1.92),
             ["Org Size", "LLM (Gemini)", "Storage", "Infra", "Total Est."],
             col_ws, bg=SLATE_100)
    rows = [
        ["Small (100–500)",    "$20–60",    "$5–15",   "$30–80",   "$55–155/mo"],
        ["Mid-size (1K–5K)",   "$150–400",  "$30–80",  "$150–400", "$330–880/mo"],
        ["Enterprise (10K+)",  "$800–2,500","$200–500","$800–2K",  "$1,800–5K/mo"],
    ]
    ry = Inches(2.24)
    for r in rows:
        cost_row(slide, LX, ry, r, col_ws, bold_col=4)
        ry += Inches(0.30)

    add_textbox(slide, LX, ry + Inches(0.04), LW, Inches(0.18),
                "* Gemini 1.5 Flash pricing, 50% cache hit rate, standard cloud hosting. Actual costs depend on usage frequency.",
                font_size=7.5, color=SLATE_400)

    section_divider(slide, LX, ry + Inches(0.28), LW, "Per-Operation AI Cost Breakdown")
    op_rows_y = ry + Inches(0.52)
    op_ws = [Inches(1.65), Inches(1.0), Inches(1.05), Inches(1.1), Inches(0.80)]
    op_h = ["Operation", "Tokens (est.)", "Cost / Call", "Cache Eligible", ""]
    cost_row(slide, LX, op_rows_y, op_h[:4], op_ws[:4], bg=SLATE_100)
    op_rows_y += Inches(0.30)
    ops = [
        ("Resume Analysis",        "2,000–4,000", "~$0.001–0.004", "Yes (24h TTL)"),
        ("Interview Evaluation",   "500–1,500",   "~$0.0005–0.002","Partial"),
        ("Assessment Gen (10 Qs)", "3,000–6,000", "~$0.002–0.006", "Yes"),
        ("Roadmap Generation",     "2,000–5,000", "~$0.001–0.005", "Yes (48h TTL)"),
    ]
    for op in ops:
        cost_row(slide, LX, op_rows_y, list(op), op_ws[:4])
        op_rows_y += Inches(0.30)

    # ── RIGHT: Optimization levers + LLM rationale ───────────────────────────
    RX = Inches(6.90)
    RW = Inches(6.00)
    section_divider(slide, RX, Inches(1.68), RW, "Cost Optimization Levers")

    levers = [
        ("💾", "Response Caching",
         "Platform already caches AI responses by prompt hash. Identical requests return cached results — reducing LLM calls by an estimated 40–60% in typical usage."),
        ("📦", "Async Batching",
         "Celery workers batch non-urgent tasks (roadmap generation, PDF reports) into off-peak queues, reducing peak-time API spend."),
        ("🔄", "Model Tiering",
         "Smaller models (Llama 3.1 8B via OpenRouter) handle lower-stakes tasks; Gemini Flash reserved for high-accuracy evaluation only."),
        ("📐", "Local NLP First",
         "Skill extraction, semantic similarity, and fuzzy matching run on local models (spaCy, sentence-transformers) — zero API cost."),
    ]
    ly = Inches(1.92)
    for icon, title, desc in levers:
        h = Inches(0.80)
        add_rect(slide, RX, ly, RW, h, fill_color=SLATE_50, line_color=SLATE_200, line_width_pt=0.4)
        add_textbox(slide, RX + Inches(0.08), ly + Inches(0.07), Inches(0.24), Inches(0.24),
                    icon, font_size=12)
        add_textbox(slide, RX + Inches(0.36), ly + Inches(0.08), RW - Inches(0.44), Inches(0.20),
                    title, font_size=10, bold=True, color=SLATE_900)
        add_textbox(slide, RX + Inches(0.36), ly + Inches(0.30), RW - Inches(0.44), Inches(0.44),
                    desc, font_size=8.5, color=SLATE_600)
        ly += h + Inches(0.08)

    section_divider(slide, RX, ly + Inches(0.06), RW, "Why LLM vs. Traditional ML?")
    add_rect(slide, RX, ly + Inches(0.30), RW, Inches(1.10),
             fill_color=BLUE_50, line_color=BLUE_100, line_width_pt=0.5)
    add_textbox(slide, RX + Inches(0.15), ly + Inches(0.38), RW - Inches(0.30), Inches(0.95),
                "Traditional ML requires labeled training data for each task — interview evaluation, roadmap generation, and question creation would each need separate models, datasets, and retraining pipelines.\n\nLLMs provide these capabilities out-of-the-box via prompt engineering, reducing development time from months to days while supporting domain fine-tuning. For a platform with diverse evaluation tasks, LLMs offer the best capability-to-cost ratio.",
                font_size=8.5, color=SLATE_700)


# ════════════════════════════════════════════════════════════════════════════
# SLIDE 7 — Future Potential + Conclusion
# ════════════════════════════════════════════════════════════════════════════

def make_slide7():
    slide = prs.slides.add_slide(blank_layout)
    slide_bg(slide)
    brand_strip(slide)

    add_title_block(
        slide,
        label="07 — Future Potential & Conclusion",
        title="From internal platform to enterprise workforce intelligence.",
        subtitle="CareerAI has the technical foundation, domain coverage, and architectural modularity to evolve into a full enterprise SaaS product.",
        left=Inches(0.45), top=Inches(0.65)
    )

    # ── LEFT: Roadmap ────────────────────────────────────────────────────────
    LX = Inches(0.40)
    LW = Inches(5.85)
    section_divider(slide, LX, Inches(1.68), LW, "Near-Term Enhancements  (0–6 months)")

    near = [
        ("🔗", "HRMS Integration",         "Sync employee data from SAP, Workday, or BambooHR via API"),
        ("📧", "Email Digest Reports",      "Weekly readiness summary emails to managers and admins"),
        ("📱", "Mobile-Responsive UI",      "PWA or React Native candidate app"),
        ("📊", "Analytics Export",          "Excel/CSV downloads for all dashboard views"),
    ]
    fy = Inches(1.92)
    for icon, title, desc in near:
        future_pill_row(slide, LX, fy, LW, icon, title, desc)
        fy += Inches(0.33)

    section_divider(slide, LX, fy + Inches(0.06), LW, "Medium-Term Expansion  (6–18 months)")
    medium = [
        ("🎓", "LMS Integration",           "Connect Moodle, Coursera, LinkedIn Learning for course tracking"),
        ("🤖", "AI Copilot for Candidates", "Conversational learning assistant and career advisor"),
        ("📈", "Predictive Readiness Model","ML-based deployment date forecasting"),
        ("🏭", "Multi-Tenant SaaS",         "Isolated organisational data with shared infrastructure"),
    ]
    fy += Inches(0.30)
    for icon, title, desc in medium:
        future_pill_row(slide, LX, fy, LW, icon, title, desc)
        fy += Inches(0.33)

    section_divider(slide, LX, fy + Inches(0.06), LW, "Enterprise Vision  (18+ months)")
    enterprise = [
        ("🌐", "Workforce Forecasting",         "Predict skill gaps before project demand arises"),
        ("🔍", "Market Skill Benchmarking",      "Compare org competencies against industry benchmarks"),
        ("⚙️", "Automated Deployment Matching",  "AI recommends best-fit candidates for projects"),
    ]
    fy += Inches(0.30)
    for icon, title, desc in enterprise:
        future_pill_row(slide, LX, fy, LW, icon, title, desc)
        fy += Inches(0.33)

    # ── RIGHT: Deployment options + maturity + quote ─────────────────────────
    RX = Inches(6.60)
    RW = Inches(6.30)
    section_divider(slide, RX, Inches(1.68), RW, "Deployment Model Options")

    models = [
        ("🏢 Internal Enterprise Tool",
         "Deploy on internal infrastructure or private cloud. Single-tenant, full data ownership. Best for CompanyXYZ-internal workforce management. Lowest compliance risk.",
         GREEN_100, RGBColor(0xBB,0xF7,0xD0), GREEN_600),
        ("☁️ Internal SaaS Product",
         "Multi-tenant SaaS for CompanyXYZ clients and partner organisations. Revenue potential through per-seat or usage-based pricing. Requires hardening and compliance.",
         BLUE_50, BLUE_100, BLUE_700),
        ("🔌 API-First Integration",
         "Expose readiness scores, skill profiles, and analytics as APIs for integration into existing HR and project management tools.",
         SLATE_50, SLATE_200, SLATE_700),
    ]
    my = Inches(1.92)
    for title, desc, bg, border, fg in models:
        h = Inches(0.80)
        add_rect(slide, RX, my, RW, h, fill_color=bg, line_color=border, line_width_pt=0.5)
        add_textbox(slide, RX + Inches(0.14), my + Inches(0.08), RW - Inches(0.28), Inches(0.22),
                    title, font_size=10, bold=True, color=fg)
        add_textbox(slide, RX + Inches(0.14), my + Inches(0.32), RW - Inches(0.28), Inches(0.42),
                    desc, font_size=8.5, color=SLATE_700)
        my += h + Inches(0.08)

    section_divider(slide, RX, my + Inches(0.06), RW, "Platform Maturity Today")
    maturity = [
        ("Core Features",     "90%",  0.90, BLUE_600),
        ("AI Pipeline",       "85%",  0.85, BLUE_600),
        ("Admin Analytics",   "80%",  0.80, BLUE_600),
        ("Production Scale",  "50%",  0.50, AMBER_600),
        ("Ext. Integrations", "15%",  0.15, SLATE_400),
    ]
    my += Inches(0.30)
    for lbl, val, pct, color in maturity:
        progress_bar(slide, RX, my, RW, lbl, val, pct,
                     bar_color=color, label_w=Inches(1.45))
        my += Inches(0.28)

    # Closing quote
    my += Inches(0.12)
    qh = Inches(0.80)
    add_rect(slide, RX, my, RW, qh, fill_color=BLUE_600)
    add_textbox(slide, RX + Inches(0.20), my + Inches(0.10), RW - Inches(0.40), Inches(0.45),
                '"CareerAI transforms workforce readiness from manual tracking into intelligent, continuous learning."',
                font_size=11, bold=False, color=WHITE, align=PP_ALIGN.CENTER)
    add_textbox(slide, RX + Inches(0.20), my + Inches(0.56), RW - Inches(0.40), Inches(0.18),
                "CareerAI for CompanyXYZ — Internal Platform",
                font_size=8, color=RGBColor(0xBF,0xD7,0xFF), align=PP_ALIGN.CENTER)


# ════════════════════════════════════════════════════════════════════════════
# Build & save
# ════════════════════════════════════════════════════════════════════════════

print("Building slide 1 — Problem & Vision …")
make_slide1()
print("Building slide 2 — Platform Features …")
make_slide2()
print("Building slide 3 — Architecture & Data Flow …")
make_slide3()
print("Building slide 4 — Business Impact …")
make_slide4()
print("Building slide 5 — Scalability & Production …")
make_slide5()
print("Building slide 6 — AI Cost Analysis …")
make_slide6()
print("Building slide 7 — Future Potential & Conclusion …")
make_slide7()

OUTPUT = "CareerAI_CompanyXYZ_Presentation.pptx"
prs.save(OUTPUT)
print(f"\n✓ Saved → {OUTPUT}")
