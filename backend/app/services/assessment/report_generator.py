import os
from fpdf import FPDF
from datetime import datetime
from pathlib import Path
from typing import Dict, Any

class AssessmentReportGenerator:
    """Generates PDF reports for assessments."""
    
    def __init__(self, output_dir: str = "reports"):
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(exist_ok=True)

    def generate_pdf(self, results: Dict[str, Any], learner_id: str) -> str:
        # Use Helvetica as a more standard font
        pdf = FPDF(orientation='P', unit='mm', format='A4')
        pdf.add_page()
        
        # Add a light blue header background
        pdf.set_fill_color(235, 245, 255)
        pdf.rect(0, 0, 210, 40, 'F')
        
        # Header
        pdf.set_font("helvetica", "B", 24)
        pdf.set_text_color(30, 58, 138) # Dark Blue
        pdf.set_y(10)
        pdf.cell(0, 15, "ASSESSMENT REPORT", ln=True, align="C")
        
        pdf.set_font("helvetica", "B", 10)
        pdf.set_text_color(59, 130, 246) # Blue
        pdf.cell(0, 5, "AI CAREER PLATFORM | INTELLIGENT ANALYTICS", ln=True, align="C")
        
        pdf.set_y(45)
        
        # Summary Section
        pdf.set_font("helvetica", "B", 14)
        pdf.set_text_color(15, 23, 42)
        pdf.cell(0, 10, "1. Executive Summary", ln=True)
        pdf.line(10, pdf.get_y(), 200, pdf.get_y())
        pdf.ln(5)
        
        pdf.set_font("helvetica", "", 11)
        pdf.set_text_color(51, 65, 85)
        stats = results.get("performance_analytics", {})
        summary_text = (
            f"This report summarizes the assessment performance for learner {learner_id}. "
            f"The assessment was completed with an overall score of {stats.get('overall_score', 0)}%, "
            f"answering {stats.get('questions_correct', 0)} out of {stats.get('questions_total', 0)} questions correctly. "
            f"The total time invested was {stats.get('time_taken_minutes', 0)} minutes."
        )
        pdf.multi_cell(0, 7, summary_text)
        pdf.ln(10)
        
        # Performance Details
        pdf.set_font("helvetica", "B", 14)
        pdf.set_text_color(15, 23, 42)
        pdf.cell(0, 10, "2. Performance Breakdown", ln=True)
        pdf.line(10, pdf.get_y(), 200, pdf.get_y())
        pdf.ln(5)
        
        # Table Header
        pdf.set_fill_color(241, 245, 249)
        pdf.set_font("helvetica", "B", 10)
        pdf.cell(80, 10, " Knowledge Area", border=1, fill=True)
        pdf.cell(40, 10, " Success Rate", border=1, fill=True)
        pdf.cell(35, 10, " Questions", border=1, fill=True)
        pdf.cell(35, 10, " Correct", border=1, fill=True, ln=True)
        
        pdf.set_font("helvetica", "", 10)
        analytics = results.get("learning_analytics", {})
        knowledge_areas = analytics.get("knowledge_area_analysis", {})
        
        for area, data in knowledge_areas.items():
            # Clean text to avoid encoding issues
            clean_area = area.encode('ascii', 'ignore').decode('ascii')
            pdf.cell(80, 10, f" {clean_area}", border=1)
            pdf.cell(40, 10, f" {round(data.get('success_rate', 0) * 100)}%", border=1)
            pdf.cell(35, 10, f" {data.get('total', 0)}", border=1)
            pdf.cell(35, 10, f" {data.get('correct', 0)}", border=1, ln=True)
        
        pdf.ln(10)
        
        # Recommendations
        pdf.set_font("helvetica", "B", 14)
        pdf.set_text_color(15, 23, 42)
        pdf.cell(0, 10, "3. Personalized Recommendations", ln=True)
        pdf.line(10, pdf.get_y(), 200, pdf.get_y())
        pdf.ln(5)
        
        rec = results.get("adaptive_recommendations", {})
        
        pdf.set_font("helvetica", "B", 11)
        pdf.set_text_color(16, 185, 129) # Emerald
        pdf.cell(0, 8, "Primary Focus Areas:", ln=True)
        pdf.set_font("helvetica", "", 11)
        pdf.set_text_color(51, 65, 85)
        for area in rec.get("focus_areas", []):
            clean_area = area.encode('ascii', 'ignore').decode('ascii')
            pdf.cell(0, 7, f" > {clean_area}", ln=True)
            
        pdf.ln(5)
        pdf.set_font("helvetica", "B", 11)
        pdf.set_text_color(245, 158, 11) # Amber
        pdf.cell(0, 8, "Suggested Learning Path:", ln=True)
        pdf.set_font("helvetica", "", 11)
        pdf.set_text_color(51, 65, 85)
        for suggestion in rec.get("study_suggestions", []):
            clean_s = suggestion.encode('ascii', 'ignore').decode('ascii')
            pdf.multi_cell(0, 7, f" * {clean_s}")
            
        # Footer
        pdf.set_y(-20)
        pdf.set_font("helvetica", "I", 8)
        pdf.set_text_color(148, 163, 184)
        pdf.cell(0, 10, f"Page {pdf.page_no()} | AI Career Platform - Proprietary & Confidential", align="C")
        
        # Save file
        filename = f"assessment_{learner_id}_{int(datetime.now().timestamp())}.pdf"
        filepath = self.output_dir / filename
        pdf.output(str(filepath))
        
        return str(filepath)
