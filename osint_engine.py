from typing import TypedDict, List, Dict, Any, Optional
from langgraph.graph import StateGraph, END
from langchain_community.tools.ddg_search import DuckDuckGoSearchRun
from langchain_ollama import OllamaLLM
import json
import os

# Set to True to test without a running Ollama server
MOCK_LLM = os.getenv("MOCK_LLM", "true").lower() == "true"

# 1. State Definition
class OSINTState(TypedDict):
    candidate_id: str
    candidate_name: str
    github_handle: Optional[str]
    linkedin_url: Optional[str]
    resume_text: Optional[str]
    queries: List[str]
    search_results: List[Dict[str, str]]
    cv_analysis: Dict[str, Any]
    analysis: str
    deck_report: str
    interview_questions: List[str]
    report: Dict[str, Any]

# 2. Planning Node: Generate search queries
def planner_node(state: OSINTState):
    """Generates comprehensive search queries based on candidate information."""
    name = state.get("candidate_name", "Unknown Candidate")
    github = state.get("github_handle")
    linkedin = state.get("linkedin_url")
    
    # Base queries
    queries = [
        f"\"{name}\" software engineer professional overview",
        f"\"{name}\" technical projects and contributions"
    ]
    
    # Targeted queries
    if github:
        queries.append(f"site:github.com {github}")
        queries.append(f"\"{github}\" contributions overview")
    if linkedin:
        queries.append(f"\"{name}\" linkedin experience details")
    
    # Broadening searches
    queries.append(f"\"{name}\" stackoverflow profile")
    queries.append(f"\"{name}\" technical blog or portfolio")
    queries.append(f"\"{name}\" conference talks or research papers")
        
    return {"queries": queries}

# 3. Search Node: Execute DuckDuckGo searches
def search_node(state: OSINTState):
    """Executes searches using DuckDuckGo."""
    ddg = DuckDuckGoSearchRun()
    results = []
    # Limit number of searches to avoid rate limiting and long run times
    for query in state["queries"][:6]:
        try:
            res = ddg.run(query)
            results.append({"query": query, "content": res})
        except Exception as e:
            results.append({"query": query, "content": f"Search failed: {str(e)}"})
    return {"search_results": results}

# 4. CV Analyzer Node: Extract key details from resume
def cv_analyzer_node(state: OSINTState):
    """Analyzes the candidate's CV/Resume text."""
    resume_text = state.get("resume_text", "No CV provided.")
    
    if MOCK_LLM:
        return {
            "cv_analysis": {
                "skills": ["Python", "LangGraph", "FastAPI"],
                "experience_years": 5,
                "education": "BS Computer Science",
                "claimed_projects": ["AI Agent Framework", "Data Pipeline"]
            }
        }
    
    llm = OllamaLLM(model="llama3")
    prompt = f"""
    Extract key information from the following CV/Resume text:
    {resume_text}
    
    Provide output in JSON format:
    {{
        "skills": ["list of strings"],
        "experience_years": integer,
        "education": "highest degree",
        "claimed_projects": ["notable project titles"]
    }}
    """
    try:
        res = llm.invoke(prompt)
        # Simple extraction - in production, use a structured output parser
        cv_data = json.loads(res[res.find("{"):res.rfind("}")+1])
    except:
        cv_data = {"skills": [], "experience_years": 0, "education": "N/A", "claimed_projects": []}
        
    return {"cv_analysis": cv_data}

# 5. Deep Analysis Node: Cross-Verify OSINT with CV
def deep_analysis_node(state: OSINTState):
    """Performs deep cross-verification and generates the 'Deck Analysis' report."""
    name = state["candidate_name"]
    cv = state["cv_analysis"]
    osint = state["search_results"]
    
    if MOCK_LLM:
        deck = f"""# OSINT DEEP-DIVE REPORT: {name}

## 1. Executive Summary
The candidate shows high digital visibility. OSINT data confirms major claims in the CV.

## 2. Technical Footprint (GitHub/Web)
- **GitHub**: Found handle. Strong activity in Python.
- **Notable Projects**: Found mentions of 'High Performance CRM' which matches CV.

## 3. Career Progression
- Education verified via web presence.
- Current role matches LinkedIn snippet.

## 4. Integrity Check
- **Discrepancies**: None found.
- **Skill Validation**: High confidence in 'Python' and 'Distributed Systems'.
"""
        return {"deck_report": deck, "analysis": "Deep analysis completed (Mock)"}

    llm = OllamaLLM(model="llama3")
    
    context = ""
    for r in osint:
        context += f"### Query: {r['query']}\n{r['content']}\n\n"
    
    prompt = f"""
    You are an Expert OSINT Investigator. Perform a DEEP ANALYSIS on candidate '{name}'.
    
    CV DATA (Ground Truth):
    {json.dumps(cv, indent=2)}
    
    OSINT SEARCH DATA:
    {context}
    
    TASK:
    Generate a detailed DECK ANALYSIS in Markdown. 
    1. Validate CV claims against OSINT data.
    2. Identify specific GitHub projects, LinkedIn roles, or publications.
    3. Flag ANY discrepancies or red flags (missing roles, inflated years, etc).
    
    STRUCTURE:
    # OSINT DEEP-DIVE REPORT: {name}
    ## 1. Executive Summary
    ## 2. Technical Footprint
    ## 3. Career Progression
    ## 4. Integrity & Verification
    """
    
    try:
        deck = llm.invoke(prompt)
    except Exception as e:
        deck = f"Deep analysis failed: {str(e)}"
        
    return {"deck_report": deck, "analysis": "Deep analysis completed"}

# 6. Question Generator Node: Tailor interview questions
def question_generator_node(state: OSINTState):
    """Generates specific interview questions based on CV and OSINT."""
    name = state["candidate_name"]
    cv = state["cv_analysis"]
    analysis = state["deck_report"]
    
    if MOCK_LLM:
        return {
            "interview_questions": [
                f"Your CV mentions '{cv['claimed_projects'][0]}', can you explain the architecture?",
                "We found your GitHub profile; what was your most challenging contribution in Python?",
                "How do you ensure data integrity in your distributed systems projects?"
            ]
        }
        
    llm = OllamaLLM(model="llama3")
    prompt = f"""
    Based on the following OSINT Report and CV Analysis for '{name}', generate 5-8 high-quality technical interview questions.
    
    CV ANALYSIS:
    {json.dumps(cv, indent=2)}
    
    OSINT REPORT:
    {analysis}
    
    GOAL:
    - Drill down into specific claimed skills.
    - Ask about specific projects mentioned in OSINT.
    - If there are discrepancies, phrase them as clarifying questions.
    """
    
    try:
        res = llm.invoke(prompt)
        questions = [q.strip() for q in res.split("\n") if q.strip() and (q.strip()[0].isdigit() or q.strip().startswith("-"))]
    except:
        questions = ["Could not generate questions due to LLM error."]
        
    return {"interview_questions": questions}

# 7. Reporting Node: Format into final BackgroundReport
def reporter_node(state: OSINTState):
    """Finalizes the report structure."""
    report = {
        "candidate_id": state["candidate_id"],
        "sources_checked": ["DuckDuckGo", "GitHub (OSINT)", "LinkedIn (OSINT)"],
        "github_summary": {
            "handle": state.get("github_handle"),
            "found_mentions": any("github.com" in r['content'].lower() for r in state["search_results"])
        },
        "deep_analysis": state["deck_report"],
        "suggested_interview_questions": state["interview_questions"],
        "integrity_signals": {
            "discrepancy_flag": "flag" in state["deck_report"].lower() or "discrepancy" in state["deck_report"].lower()
        }
    }
    return {"report": report}

# 6. Build the Graph
def create_osint_graph():
    workflow = StateGraph(OSINTState)
    
    workflow.add_node("planner", planner_node)
    workflow.add_node("searcher", search_node)
    workflow.add_node("cv_analyzer", cv_analyzer_node)
    workflow.add_node("analyzer", deep_analysis_node)
    workflow.add_node("question_gen", question_generator_node)
    workflow.add_node("reporter", reporter_node)
    
    workflow.set_entry_point("planner")
    workflow.add_edge("planner", "searcher")
    workflow.add_edge("searcher", "cv_analyzer")
    workflow.add_edge("cv_analyzer", "analyzer")
    workflow.add_edge("analyzer", "question_gen")
    workflow.add_edge("question_gen", "reporter")
    workflow.add_edge("reporter", END)
    
    return workflow.compile()

osint_graph = create_osint_graph()

if __name__ == "__main__":
    # Internal test run
    sample_state = {
        "candidate_id": "test-uuid-001",
        "candidate_name": "Linus Torvalds",
        "github_handle": "torvalds",
        "linkedin_url": None,
        "resume_text": "Linus Torvalds. Creator of Linux and Git. 30+ years of experience in system programming. Skilled in C, Assembly, and Distributed Systems.",
        "queries": [],
        "search_results": [],
        "cv_analysis": {},
        "analysis": "",
        "deck_report": "",
        "interview_questions": [],
        "report": {}
    }
    
    print("--- Starting OSINT Workflow for Linus Torvalds ---")
    final_state = osint_graph.invoke(sample_state)
    print("\n--- DECK ANALYSIS ---")
    print(final_state["deck_report"])
    print("\n--- INTERVIEW QUESTIONS ---")
    for q in final_state["interview_questions"]:
        print(f" - {q}")
    print("\n--- Background Report Summary ---")
    print(json.dumps(final_state["report"], indent=2))
