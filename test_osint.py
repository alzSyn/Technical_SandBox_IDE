from osint_engine import osint_graph
import json
import argparse

def run_test(name, github=None, linkedin=None, resume=None):
    print(f"\n[TEST] Running Deep OSINT for: {name}")
    print(f"       GitHub: {github}")
    print(f"       LinkedIn: {linkedin}")
    
    initial_state = {
        "candidate_id": "test-uuid-1234",
        "candidate_name": name,
        "github_handle": github,
        "linkedin_url": linkedin,
        "resume_text": resume or f"{name} is a software engineer with expertise in Python and AI.",
        "queries": [],
        "search_results": [],
        "cv_analysis": {},
        "analysis": "",
        "deck_report": "",
        "interview_questions": [],
        "report": {}
    }
    
    try:
        final_state = osint_graph.invoke(initial_state)
        
        print("\n" + "="*50)
        print("OSINT DECK ANALYSIS")
        print("="*50)
        print(final_state["deck_report"])
        
        print("\n" + "="*50)
        print("SUGGESTED INTERVIEW QUESTIONS")
        print("="*50)
        for i, q in enumerate(final_state["interview_questions"], 1):
            print(f"{i}. {q}")
        
        print("\n" + "="*50)
        print("📊 TECHNICAL FOOTPRINT SUMMARY")
        print("="*50)
        print(json.dumps(final_state["report"]["github_summary"], indent=2))
        
    except Exception as e:
        print(f"\n[ERROR] test failed: {str(e)}")
        import traceback
        traceback.print_exc()

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Test Deep OSINT Backgrounding Node")
    parser.add_argument("--name", type=str, default="Guido van Rossum", help="Candidate name")
    parser.add_argument("--github", type=str, default="gvanrossum", help="GitHub handle")
    parser.add_argument("--linkedin", type=str, default=None, help="LinkedIn URL")
    parser.add_argument("--resume", type=str, default=None, help="Resume text snippet")
    
    args = parser.parse_args()
    
    run_test(args.name, args.github, args.linkedin, args.resume)
